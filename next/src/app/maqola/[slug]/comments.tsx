"use client";

import { FormEvent, useEffect, useState } from "react";

type Comment = { authorName: string; body: string; createdAt?: string };

function isComment(value: unknown): value is Comment {
  return (
    typeof value === "object" &&
    value !== null &&
    "authorName" in value &&
    typeof value.authorName === "string" &&
    "body" in value &&
    typeof value.body === "string"
  );
}

export default function ArticleComments({ documentId }: { documentId: string }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/articles/${encodeURIComponent(documentId)}/comments`)
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error("Izohlarni yuklab bo‘lmadi.");
        if (
          typeof payload === "object" &&
          payload !== null &&
          "data" in payload &&
          Array.isArray(payload.data) &&
          active
        ) {
          setComments(payload.data.filter(isComment));
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setMessage(error instanceof Error ? error.message : "Izohlarni yuklab bo‘lmadi.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [documentId]);

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setMessage("");
    try {
      const response = await fetch(`/api/articles/${encodeURIComponent(documentId)}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorName: name, body }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Izoh yuborilmadi. Iltimos, qayta urinib ko‘ring.";
        throw new Error(errorMessage);
      }
      setName("");
      setBody("");
      setMessage("Izoh yuborildi. Moderator tasdiqlagach saytda ko‘rinadi.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Izoh yuborilmadi.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="comments-section">
      <div className="article-heading">
        <span className="eyebrow">FIKR VA MULOHAZA</span>
        <h2>Izohlar</h2>
      </div>
      {loading ? (
        <p className="muted-copy">Izohlar yuklanmoqda…</p>
      ) : comments.length ? (
        <div className="comments-list">
          {comments.map((comment, index) => (
            <article className="comment" key={`${comment.authorName}-${comment.createdAt ?? index}`}>
              <strong>{comment.authorName}</strong>
              <p>{comment.body}</p>
              {comment.createdAt && (
                <time dateTime={comment.createdAt}>
                  {new Intl.DateTimeFormat("uz-UZ", { dateStyle: "medium" }).format(new Date(comment.createdAt))}
                </time>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="muted-copy">Hozircha izohlar yo‘q. Birinchi bo‘lib fikr bildiring.</p>
      )}
      <form className="comment-form" onSubmit={submitComment}>
        <h3>Izoh qoldiring</h3>
        <label>Ismingiz<input required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Izohingiz<textarea required minLength={2} maxLength={2000} rows={4} value={body} onChange={(event) => setBody(event.target.value)} /></label>
        <button className="button" type="submit" disabled={sending}>{sending ? "Yuborilmoqda…" : "Izoh yuborish"}</button>
        {message && <p className="form-message" role="status">{message}</p>}
      </form>
    </section>
  );
}
