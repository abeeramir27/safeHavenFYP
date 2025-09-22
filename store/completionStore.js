// store/completionStore.js
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "completedTasks_v1";

export async function getCompletedTasks() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn("getCompletedTasks error", e);
    return [];
  }
}

export async function setTaskComplete(id) {
  const list = await getCompletedTasks();
  if (!list.includes(id)) {
    const next = [...list, id];
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    return next;
  }
  return list;
}

export async function setTaskIncomplete(id) {
  const list = await getCompletedTasks();
  const next = list.filter((t) => t !== id);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
