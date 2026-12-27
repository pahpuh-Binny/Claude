// Only the Firebase pieces the app uses. Rebuild with: npm install && npm run build
export { initializeApp, deleteApp } from "firebase/app";
export {
  initializeAuth, indexedDBLocalPersistence, onAuthStateChanged, signOut, updateProfile,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, connectAuthEmulator,
} from "firebase/auth";
export {
  initializeFirestore, persistentLocalCache, connectFirestoreEmulator, collection, doc,
  getDoc, getDocsFromServer, waitForPendingWrites, setDoc, deleteDoc, onSnapshot, query, orderBy, limit, terminate, clearIndexedDbPersistence,
} from "firebase/firestore";
