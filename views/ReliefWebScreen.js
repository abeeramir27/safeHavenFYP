import React, { useState, useEffect } from "react";

const getUrgencyColor = (urgency) => {
  switch (urgency) {
    case "high":
      return "border-red-500";
    case "medium":
      return "border-orange-500";
    case "low":
      return "border-yellow-500";
    default:
      return "border-gray-500";
  }
};

const getUrgency = (disasterType) => {
  const highUrgencyTypes = ["Flood", "Heat Wave"];
  const mediumUrgencyTypes = ["Cyclone", "Thunderstorm"];
  const lowUrgencyTypes = ["Drought", "Wildfire"];

  if (highUrgencyTypes.some((type) => disasterType.includes(type))) {
    return "high";
  }
  if (mediumUrgencyTypes.some((type) => disasterType.includes(type))) {
    return "medium";
  }
  if (lowUrgencyTypes.some((type) => disasterType.includes(type))) {
    return "low";
  }
  return "low"; // Default to low urgency if type is not recognized
};

const ReliefWebApp = () => {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        setLoading(true);
        setError(null);

        // Fetching reports from the ReliefWeb API for Pakistan.
        // The API requires 'filter[field]' and 'filter[value]' for a single filter.
        const apiUrl = "https://api.reliefweb.int/v1/reports";
        const queryParams = {
          appname: "disaster-alert-app",
          "filter[field]": "primary_country.name",
          "filter[value]": "Pakistan",
          sort: "date.created:desc",
          limit: "10",
          "fields[include]":
            "title,date.created,disaster.name,primary_country.name",
        };

        const queryString = new URLSearchParams(queryParams).toString();
        const response = await fetch(`${apiUrl}?${queryString}`);

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        const rawAlerts = data.data;

        // Map the API response to a more usable format for our UI
        const formattedAlerts = rawAlerts.map((item) => {
          const attributes = item.fields;
          const disasterType = attributes.disaster?.[0]?.name || "N/A";
          return {
            id: item.id,
            type: disasterType,
            //location: attributes.primary_country?.[0]?.name || 'Pakistan',
            location:
              attributes.primary_country?.[0]?.name ||
              "United States of America",
            description: attributes.title,
            date: new Date(attributes.date.created).toLocaleDateString(),
            urgency: getUrgency(disasterType),
          };
        });

        setAlerts(formattedAlerts);
      } catch (e) {
        setError("Failed to fetch disaster alerts. Please try again later.");
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    fetchAlerts();
  }, []);

  return (
    <div className="flex flex-col min-h-screen bg-gray-100 font-sans antialiased">
      <script src="https://cdn.tailwindcss.com"></script>
      <div className="bg-blue-600 text-white p-6 shadow-md">
        <h1 className="text-3xl font-bold text-center">
          Pakistan Disaster Alerts
        </h1>
        <p id="source" className="text-sm text-center mt-2">
          Data provided by ReliefWeb
        </p>
      </div>

      <div className="flex-grow p-4 overflow-y-auto">
        {loading && (
          <div className="flex flex-col items-center justify-center p-8">
            <svg
              className="animate-spin h-10 w-10 text-blue-600"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              ></circle>
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              ></path>
            </svg>
            <p className="mt-4 text-xl text-gray-700">Fetching alerts...</p>
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <p className="text-xl text-red-500">{error}</p>
          </div>
        )}

        {!loading && !error && alerts.length === 0 && (
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <p className="text-xl text-gray-700">
              No active alerts at this time.
            </p>
          </div>
        )}

        {!loading && !error && alerts.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            {alerts.map((item) => (
              <div
                key={item.id}
                className={`bg-white rounded-xl p-5 shadow-lg border-l-8 ${getUrgencyColor(
                  item.urgency
                )} transform transition-transform duration-300 hover:scale-105`}
              >
                <h2 className="text-xl md:text-2xl font-semibold text-gray-800 mb-2">
                  {item.type}
                </h2>
                <p className="text-sm md:text-base text-gray-600 mb-1">
                  <strong className="font-medium">Location:</strong>{" "}
                  {item.location}
                </p>
                <p className="text-sm md:text-base text-gray-600 mb-4">
                  <strong className="font-medium">Date:</strong> {item.date}
                </p>
                <p className="text-sm md:text-base text-gray-700 italic">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ReliefWebApp;
