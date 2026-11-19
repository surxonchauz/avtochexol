"use client";

import { useState } from "react";

export default function ShareButton() {
  const [message, setMessage] = useState("");

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: document.title, url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setMessage("Havola nusxalandi");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") {
        setMessage("Havolani ulashib bo‘lmadi.");
      }
    }
  }

  return (
    <span className="share-control">
      <button type="button" className="share-button" onClick={share}>Ulashish ↗</button>
      {message && <small role="status">{message}</small>}
    </span>
  );
}
