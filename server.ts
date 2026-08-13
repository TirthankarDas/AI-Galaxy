import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, GenerateVideosOperation, Type } from "@google/genai";
import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import fs from "fs";

// Initialize Firebase Admin
let firebaseApp: any = null;
try {
  const configContent = fs.readFileSync(path.join(process.cwd(), "firebase-applet-config.json"), "utf-8");
  const config = JSON.parse(configContent);
  if (config.projectId && getApps().length === 0) {
    firebaseApp = initializeApp({
      projectId: config.projectId,
    });
  }
} catch (error) {
  console.warn("Failed to initialize Firebase Admin:", error);
}

// Authentication middleware
const requireAuth = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const token = authHeader.split("Bearer ")[1];
  try {
    if (getApps().length === 0) {
      throw new Error("Firebase Admin not initialized");
    }
    const decodedToken = await getAuth().verifyIdToken(token);
    (req as any).user = decodedToken;
    next();
  } catch (error) {
    console.error("Auth error:", error);
    res.status(401).json({ error: "Unauthorized" });
  }
};


const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  // Expose public Firebase Config
  app.get("/api/firebase-config", (req, res) => {
    try {
      const configContent = fs.readFileSync(path.join(process.cwd(), "firebase-applet-config.json"), "utf-8");
      const config = JSON.parse(configContent);
      res.json({
        apiKey: config.apiKey,
        authDomain: config.authDomain,
        projectId: config.projectId,
        storageBucket: config.storageBucket,
        messagingSenderId: config.messagingSenderId,
        appId: config.appId,
        firestoreDatabaseId: config.firestoreDatabaseId,
      });
    } catch (e) {
      res.status(500).json({ error: "Failed to load config" });
    }
  });

  // API Routes
  app.post("/api/chat-title", requireAuth, async (req, res) => {
    try {
      const { message, selectedModel } = req.body;
      let response;
      try {
        response = await ai.models.generateContent({
          model: selectedModel || "gemini-2.5-flash",
          contents: [{ role: "user", parts: [{ text: `Generate a short, concise, 3 to 5 words title for this chat message: "${message}". Do not use quotes or prefixes, just the title.` }] }]
        });
      } catch (err: any) {
        console.warn("Primary model failed for chat-title, falling back to gemini-3.5-flash:", err.message);
        response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: [{ role: "user", parts: [{ text: `Generate a short, concise, 3 to 5 words title for this chat message: "${message}". Do not use quotes or prefixes, just the title.` }] }]
        });
      }
      res.json({ title: response.text?.trim() });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/chat", requireAuth, async (req, res) => {
    try {
      const { messages, systemInstruction, mode, selectedModel } = req.body;
      
      const formattedMessages = messages.map((m: any) => {
        const parts: any[] = [];
        if (m.content) parts.push({ text: m.content });
        if (m.attachments) {
          m.attachments.forEach((a: any) => {
            if (a.inlineData && a.inlineData.data) parts.push({ inlineData: a.inlineData });
          });
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts
        };
      });

      let model = selectedModel || "gemini-2.5-flash";
      let instruction = systemInstruction || "You are a helpful AI assistant called Galaxy AI. You can generate images using the generate_image tool. If the user asks for a video to be generated, you cannot generate it directly. Instead, you MUST provide them with a strong and suitable text prompt that they can use in a video generation tool.";
      
      let tools: any[] = [];
      
      const imageTool = {
        functionDeclarations: [
          {
            name: "generate_image",
            description: "Generate an image based on the user's prompt. Use this when the user asks for a picture or image.",
            parameters: {
              type: Type.OBJECT,
              properties: {
                prompt: { type: Type.STRING, description: "The prompt to generate the image." },
                aspectRatio: { type: Type.STRING, description: "The aspect ratio, e.g. '16:9', '1:1'." }
              },
              required: ["prompt"]
            }
          }
        ]
      };

      if (mode === "image") {
         instruction = "You are an image generation AI. YOU MUST immediately call the generate_image tool for the user's request. Do not ask for confirmation or explain yourself, just call the tool.";
         tools.push(imageTool);
      } else if (mode === "write") {
         instruction = "You are an expert writer and editor. Generate the most suitable, relatable, and beautifully written answers or edit the user's text accurately according to their prompts.";
      } else if (mode === "search") {
         instruction = "You are a web search assistant. Use the googleSearch tool to search the internet and provide the most proper, accurate answers extracted from many online websites and apps.";
         tools.push({ googleSearch: {} });
      } else if (mode === "deep") {
         model = selectedModel || "gemini-2.5-flash"; // Use selected model for deep thinking
         instruction = "You are a deep-thinking, meticulous research AI. Use the googleSearch tool to perform deep research across many sites. Think deeply and generate the most lengthy, elaborate, and comprehensive answers possible.";
         tools.push({ googleSearch: {} });
      } else {
         tools.push(imageTool); // Default mode
      }

      let responseStream;
      try {
        responseStream = await ai.models.generateContentStream({
          model,
          contents: formattedMessages,
          config: {
            systemInstruction: instruction,
            tools: tools.length > 0 ? tools : undefined
          }
        });
        // We might want to trigger the first chunk to ensure it doesn't throw later?
        // Actually generateContentStream throws early if rate limited.
      } catch (err: any) {
        console.warn("Primary model failed, falling back to gemini-3.5-flash:", err.message);
        try {
          model = "gemini-3.5-flash";
          responseStream = await ai.models.generateContentStream({
            model,
            contents: formattedMessages,
            config: {
              systemInstruction: instruction,
              tools: tools.length > 0 ? tools : undefined
            }
          });
        } catch (fallbackErr: any) {
          console.error("Fallback model also failed:", fallbackErr.message);
          res.write(`data: {"error": "API Rate limit exceeded or models unavailable. Please try again in a few moments."}\n\n`);
          res.end();
          return;
        }
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      for await (const chunk of responseStream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
        }
        if (chunk.functionCalls && chunk.functionCalls.length > 0) {
          for (const call of chunk.functionCalls) {
             res.write(`data: ${JSON.stringify({ type: "tool_call", name: call.name, args: call.args })}\n\n`);
             if (call.name === "generate_image") {
               try {
                 const prompt = call.args.prompt;
                 const seed = Math.floor(Math.random() * 1000000);
                 const width = call.args.aspectRatio === "16:9" ? 1024 : call.args.aspectRatio === "9:16" ? 576 : 800;
                 const height = call.args.aspectRatio === "16:9" ? 576 : call.args.aspectRatio === "9:16" ? 1024 : 800;
                 const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(String(prompt))}?seed=${seed}&width=${width}&height=${height}&nologo=true`;
                 
                 // Fetch the image to get base64
                 const imageRes = await fetch(imageUrl);
                 if (!imageRes.ok) throw new Error("Failed to fetch image from Pollinations");
                 
                 const arrayBuffer = await imageRes.arrayBuffer();
                 const buffer = Buffer.from(arrayBuffer);
                 const base64 = buffer.toString('base64');
                 
                 let description = "";
                 try {
                     let descRes;
                     try {
                         descRes = await ai.models.generateContent({
                             model: selectedModel || "gemini-2.5-flash",
                             contents: `Write a short, relatable 1-2 line description for an image generated with this prompt: "${prompt}". Just the description, no quotes or intro.`
                         });
                     } catch (err: any) {
                         descRes = await ai.models.generateContent({
                             model: "gemini-3.5-flash",
                             contents: `Write a short, relatable 1-2 line description for an image generated with this prompt: "${prompt}". Just the description, no quotes or intro.`
                         });
                     }
                     description = descRes.text?.trim() || "";
                 } catch (e) {
                     console.error("Failed to generate description:", e);
                 }
                 
                 res.write(`data: ${JSON.stringify({ type: "tool_result", name: call.name, mimeType: "image/jpeg", data: base64, description, prompt })}\n\n`);
               } catch (e: any) {
                 res.write(`data: ${JSON.stringify({ type: "tool_error", name: call.name, error: e.message })}\n\n`);
               }
             }
          }
        }
      }
      res.write("data: [DONE]\n\n");
      res.end();
    } catch (error: any) {
      console.error("Chat error:", error);
      let errorMsg = error.message || "Unknown error";
      if (errorMsg.includes("429") || errorMsg.includes("quota") || errorMsg.includes("RESOURCE_EXHAUSTED")) {
        errorMsg = "API Rate limit exceeded. Please try again in a few moments.";
      }
      res.status(500).json({ error: errorMsg });
    }
  });


  app.post("/api/video-status", requireAuth, async (req, res) => {
    try {
      const { operationName } = req.body;
      const op = new GenerateVideosOperation();
      op.name = operationName;
      const updated = await ai.operations.getVideosOperation({ operation: op });
      res.json({ done: updated.done });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get("/api/video-download", async (req, res) => {
    try {
      const operationName = req.query.operationName as string;
      const op = new GenerateVideosOperation();
      op.name = operationName;
      const updated = await ai.operations.getVideosOperation({ operation: op });
      const uri = updated.response?.generatedVideos?.[0]?.video?.uri;
      if (!uri) {
        res.status(404).send("Video not found");
        return;
      }
      const videoRes = await fetch(uri, {
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY as string },
      });
      res.setHeader('Content-Type', 'video/mp4');
      if (videoRes.body) {
        // @ts-ignore
        for await (const chunk of videoRes.body) {
           res.write(chunk);
        }
        res.end();
      } else {
        res.status(500).send("No video body");
      }
    } catch (e: any) {
      res.status(500).send(e.message);
    }
  });

  // Vite middleware for development

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
