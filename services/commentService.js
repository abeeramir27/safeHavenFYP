import {
  doc,
  collection,
  query,
  where,
  getDocs,
  getDoc,
  addDoc,
  orderBy,
  deleteDoc,
} from "firebase/firestore";
import { db } from "../firebaseConfig"; // Import Firestore instance

// Read (Fetch Data)
export const getAlertComments = async (alert_id) => {
  try {
    // get alert reference
    const alertRef = doc(db, "alert", alert_id);
    // prepare a query to selects comments that match the alertRef
    const q = query(
      collection(db, "comments"),
      where("alertRef", "==", alertRef)
      // orderBy("createdAt", "desc")
    );
    // execute the query
    const snapshot = await getDocs(q);
    // prepare a json array from query results
    const ret = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    // return the json array
    return ret;
  } catch (error) {
    console.error("Error fetching comments:", error);
    return [];
  }
};

// Fetch all comments by a specific user and join with Alert data
export const getAlertsCommentsByUser = async (userId) => {
  try {
    // 1. Query comments where user_id matches
    const q = query(collection(db, "comments"), where("userId", "==", userId));

    const snapshot = await getDocs(q);

    // 2. For each comment, fetch its related alert
    const results = await Promise.all(
      snapshot.docs.map(async (docSnap) => {
        const commentData = { id: docSnap.id, ...docSnap.data() };

        let alertData = null;
        if (commentData.alertRef) {
          const alertSnap = await getDoc(commentData.alertRef);
          if (alertSnap.exists()) {
            alertData = { id: alertSnap.id, ...alertSnap.data() };
          }
        }

        return {
          ...commentData,
          alert: alertData?.description || "N/A",
          lat: alertData?.latitude ?? null,
          lng: alertData?.longitude ?? null,
        };
      })
    );

    return results;
  } catch (error) {
    console.error("❌ Error fetching user comments with alerts:", error);
    return [];
  }
};

// save a comment
export const addComment = async (comment) => {
  try {
    // add new record
    console.log(`Adding a new comment`);
    const docRef = await addDoc(collection(db, "comments"), comment);
    // return comment id
    return docRef.id;
  } catch (error) {
    console.error("Error adding comment:", error);
    return null;
  }
};

// Delete a comment by ID
export const deleteComment = async (commentId) => {
  try {
    await deleteDoc(doc(db, "comments", commentId));
    console.log(`✅ Comment ${commentId} deleted successfully`);
    return true;
  } catch (error) {
    console.error("❌ Error deleting comment:", error);
    return false;
  }
};
