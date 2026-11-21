
"use client";

import { useEffect, useState } from "react";

export default function Home() {
  const [status, setStatus] = useState("Loading...");
  const [error, setError] = useState("");

  useEffect(() => {
    async function checkBackend() {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL;

        const response = await fetch(`${apiUrl}/api/health`);

        if (!response.ok) {
          throw new Error("Backend request failed");
        }

        const data = await response.json();
        setStatus(data.message);
      } catch (err) {
        setError(err.message);
      }
    }

    checkBackend();
  }, []);

  return (
    <main className="min-h-screen bg-black text-white flex flex-col items-center justify-center gap-4">
      <h1 className="text-4xl font-bold">
        Netflix AI Platform
      </h1>

      <p className="text-gray-400">
        Frontend and Backend Connection
      </p>

      {error ? (
        <p className="text-red-500">
          Error: {error}
        </p>
      ) : (
        <p className="text-green-400">
          {status}
        </p>
      )}
    </main>
  );
}
