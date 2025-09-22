import * as Location from "expo-location";

export const saveUserID = async (userID) => {
  try {
    await AsyncStorage.setItem("user_id", userID);
    console.log("user_id", userID, " saved");
  } catch (e) {
    console.log("Couldn't save user_id");
  }
};
export const getUserID = async () => {
  try {
    let userID = await AsyncStorage.getItem("user_id");
    console.log("user_id", userID);
  } catch (e) {
    console.log("Couldn't save user_id");
  }
};

export const getAddressFromCoords = async (latitude, longitude) => {
  try {
    const results = await Location.reverseGeocodeAsync({
      latitude,
      longitude,
    });

    if (results.length > 0) {
      const addr = results[0];
      // Combine into a readable string
      return `${addr.name || ""}, ${addr.street || ""}, ${addr.city || ""}, ${
        addr.region || ""
      }, ${addr.country || ""}`;
    }
    return "Unknown location";
  } catch (err) {
    console.error("Reverse geocode error:", err);
    return "Unknown location";
  }
};

export const getReliefWebAlerts = async () => {
  try {
    const url =
      "https://api.reliefweb.int/v1/reports" +
      "?appname=disaster-alert-app" +
      "&filter[field]=primary_country.name" +
      "&filter[value]=Pakistan" +
      "&sort=date.created:desc" +
      "&limit=10" +
      "&fields[include][]=title" +
      "&fields[include][]=date.created" +
      "&fields[include][]=disaster.name" +
      "&fields[include][]=primary_country.name" +
      "&fields[include][]=body";

    const res = await fetch(url);

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`API Error: ${res.status} - ${err}`);
    }

    const data = await res.json();

    // ✅ Keywords list
    const keywords = [
      "flood",
      "floods",
      "flash flood",
      "heatwave",
      "heatwaves",
      "hailstorm",
      "hailstorms",
      "thunderstorm",
      "thunderstorms",
      "cyclone",
      "cyclones",
      "hurricane",
      "hurricanes",
      "fog",
      "smog",
      "drought",
    ];

    // truncate helper
    const truncate = (text, maxLength = 30) =>
      text && text.length > maxLength
        ? text.substring(0, maxLength) + "..."
        : text || "No description available";

    // ✅ filter + map
    const formattedAlerts = data.data
      .filter((item) => {
        const f = item.fields;
        const disasterType = f.disaster?.[0]?.name?.toLowerCase() || "";
        const title = f.title?.toLowerCase() || "";
        const body = f.body?.toLowerCase() || "";

        // agar koi bhi keyword title, body, ya disaster name me mile
        return keywords.some(
          (k) => disasterType.includes(k) || title.includes(k)
        );
      })
      .map((item) => {
        const f = item.fields;
        const disasterType = f.disaster?.[0]?.name || "General";
        return {
          id: item.id,
          title: f.title,
          severity: disasterType,
          region: f.primary_country?.name || "Pakistan",
          date: new Date(f.date.created).toLocaleDateString(),
          description: truncate(f.body, 2000),
        };
      });

    return formattedAlerts;
  } catch (err) {
    console.error("Failed to fetch disaster alerts:", err.message);
    return [];
  }
};
