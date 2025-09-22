// services/AuthService.js
import { auth } from "../firebaseConfig";
import { onAuthStateChanged, signOut } from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const subscribeToAuthChanges = (callback) => {
  return onAuthStateChanged(auth, (user) => {
    callback(user);
  });
};

export const logout = async () => {
  try {
    await signOut(auth);
  } catch (err) {
    console.error("Logout failed:", err.message);
  }
};

export const removeUserID = async () => {
  try {
    await AsyncStorage.removeItem("user_id");
    console.log("user_id removed from storage");
  } catch (e) {
    console.log("Couldn't remove user_id");
  }
};
