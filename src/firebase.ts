import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from "firebase/auth";
import { getFirestore, initializeFirestore, collection, doc, setDoc, getDocs, getDoc, updateDoc, deleteDoc, query, where, orderBy, onSnapshot } from "firebase/firestore";

// Get this from the downloaded config or hardcode from environment variables.
// In AI Studio, we read the config from firebase-applet-config.json but on the client we don't have access to the file system.
// Wait, we can fetch it via an API endpoint from our Express server, or just paste it in.
export const fetchFirebaseConfig = async () => {
  const res = await fetch("/api/firebase-config");
  return await res.json();
};

// We will export a function to initialize because config is fetched async
let app: any;
export let auth: any;
export let db: any;

export const initFirebase = async (config: any) => {
  if (app) return;
  app = initializeApp(config);
  auth = getAuth(app);
  if (config.firestoreDatabaseId) {
    db = initializeFirestore(app, {}, config.firestoreDatabaseId);
  } else {
    db = getFirestore(app);
  }
};

export const signInWithGoogle = async () => {
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
};

export const logOut = () => signOut(auth);
