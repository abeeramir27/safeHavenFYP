// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { initializeAuth, getReactNativePersistence } from "firebase/auth";
import ReactNativeAsyncStorage from "@react-native-async-storage/async-storage";

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDyi5xuazhanYpCvAqAKaZRSTbDEZ99bvo",
  authDomain: "safeheaven-d2a58.firebaseapp.com",
  projectId: "safeheaven-d2a58",
  storageBucket: "safeheaven-d2a58.firebasestorage.app",
  messagingSenderId: "529854680049",
  appId: "1:529854680049:web:f2836bc75839bb40631250",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
// Get an instance of Firestore from the initialized Firebase app
const db = getFirestore(app);

// Ensure that authentication state persists across app restarts and sessions
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(ReactNativeAsyncStorage),
});
// Export the initialized Firebase app, Firestore instance, and authentication instance
export { app, db, auth };
