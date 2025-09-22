// services/tasksService.js
import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  deleteDoc,
} from "firebase/firestore";
import { db } from "../firebaseConfig";
import {
  getCompletedTasks,
  setTaskComplete,
  setTaskIncomplete,
} from "../store/completionStore";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ✅ Helper: check if task already exists in Firestore
async function taskExists(taskId, userId) {
  const q = query(
    collection(db, "tasks_completion"),
    where("taskId", "==", taskId),
    where("userId", "==", userId)
  );
  const snapshot = await getDocs(q);
  return !snapshot.empty; // true if found
}

// ✅ Save task completion
export const completeTask = async (taskId, userId = null) => {
  try {
    if (userId) {
      // Logged in → Firestore
      if (await taskExists(taskId, userId)) {
        console.log(`⚠️ Task ${taskId} already exists for user ${userId}`);
        return null;
      }
      const docRef = await addDoc(collection(db, "tasks_completion"), {
        taskId,
        userId,
        completedAt: new Date(),
      });
      console.log(`✅ Task ${taskId} completed in Firestore`);
      return docRef.id;
    } else {
      // Guest → AsyncStorage
      const updated = await setTaskComplete(taskId);
      console.log(`✅ Task ${taskId} saved in local storage`);
      return updated;
    }
  } catch (error) {
    console.error("❌ Error completing task:", error);
    return null;
  }
};

// ✅ Remove task completion
export const uncompleteTask = async (taskId, userId = null) => {
  try {
    if (userId) {
      // Firestore → delete
      const q = query(
        collection(db, "tasks_completion"),
        where("taskId", "==", taskId),
        where("userId", "==", userId)
      );
      const snapshot = await getDocs(q);
      await Promise.all(snapshot.docs.map((d) => deleteDoc(d.ref)));

      console.log(`✅ Task ${taskId} uncompleted in Firestore`);
      return true;
    } else {
      // Local → delete
      const updated = await setTaskIncomplete(taskId);
      console.log(`✅ Task ${taskId} removed from local storage`);
      return updated;
    }
  } catch (error) {
    console.error("❌ Error uncompleting task:", error);
    return false;
  }
};

// ✅ Get completed tasks
export const getUserCompletedTasks = async (userId = null) => {
  try {
    if (userId) {
      // Firestore
      const q = query(
        collection(db, "tasks_completion"),
        where("userId", "==", userId)
      );
      const snapshot = await getDocs(q);

      const tasks = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      console.log(`📥 Loaded ${tasks.length} tasks from Firestore`);
      return tasks.map((t) => t.taskId);
    } else {
      // Local
      const tasks = await getCompletedTasks();
      console.log(`📥 Loaded ${tasks.length} tasks from local storage`);
      return tasks;
    }
  } catch (error) {
    console.error("❌ Error fetching completed tasks:", error);
    return [];
  }
};

// ✅ Sync local storage tasks to Firestore when user logs in
export const syncLocalTasksToFirestore = async (userId) => {
  try {
    const localTasks = await getCompletedTasks();
    if (!localTasks.length) return;

    console.log(localTasks);

    for (const taskId of localTasks) {
      //   console.log("uid", userId);
      //   console.log("tid", taskId);

      if (!(await taskExists(taskId, userId))) {
        await addDoc(collection(db, "tasks_completion"), {
          taskId,
          userId,
          completedAt: new Date(),
        });
        console.log(`☁️ Synced task ${taskId} to Firestore`);
      } else {
        console.log(`⚠️ Task ${taskId} already exists in Firestore`);
      }
    }

    // ✅ Clear local storage after sync
    await AsyncStorage.removeItem("completedTasks_v1");
    console.log("🧹 Local storage cleared after sync");
  } catch (error) {
    console.error("❌ Error syncing local tasks:", error);
  }
};
