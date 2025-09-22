import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  orderBy,
  where,
} from "firebase/firestore";
import { db } from "../firebaseConfig"; // Import Firestore instance

export const getUserReportedAlerts = async () => {
  try {
    const q = query(
      collection(db, "alert"),
      orderBy("createdAt", "desc") // newest first
    );
    const snapshot = await getDocs(q);

    const ret = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
      myVote: 0,
    }));
    return ret;
  } catch (error) {
    console.error("Error fetching alerts:", error);
    return [];
  }
};

export const getUserReportedAlertLocations = async () => {
  try {
    const snapshot = await getDocs(collection(db, "alert"));
    const ret = snapshot.docs.map((doc) => ({
      id: doc.id,
      latitude: doc.data().latitude,
      longitude: doc.data().longitude,
    }));
    return ret;
  } catch (error) {
    console.error("Error fetching alert locations:", error);
    return [];
  }
};

export const getAlertsByUserId = async (userId) => {
  try {
    const q = query(
      collection(db, "alert"),
      where("user_id", "==", userId) // newest first
    );

    const snapshot = await getDocs(q);

    const ret = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
      myVote: 0,
    }));

    return ret;
  } catch (error) {
    console.error("❌ Error fetching alerts by userId:", error);
    return [];
  }
};

// Delete a comment by ID
export const deleteUserAlertDB = async (alertId) => {
  try {
    const docRef = doc(db, "alert", alertId);
    await deleteDoc(docRef);
    console.log(`✅ Alert deleted successfully`);
    return true;
  } catch (error) {
    console.error("❌ Error deleting Alert:", error);
    return false;
  }
};
