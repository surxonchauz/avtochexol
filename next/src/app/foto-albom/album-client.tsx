"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { entries, Media, mediaUrl, Project } from "@/lib/strapi";

type Props = {
  initialProjects: Project[];
  vehicleOptions: Array<{ name: string; slug: string }>;
};

export default function AlbumClient({ initialProjects, vehicleOptions }: Props) {
  const [selectedVehicle, setSelectedVehicle] = useState("");
  const [projects, setProjects] = useState(initialProjects);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialProjects.length === 20);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const filterRequestRef = useRef<AbortController | null>(null);
  const imageProjects = projects.flatMap((project) => {
    const image = mediaUrl(project.afterImage);
    return image ? [{ project, image }] : [];
  });
  const albumMedia = projects.flatMap((project) => {
    const media = [
      project.afterImage,
      ...(project.gallery ?? []),
    ].flatMap((item) => {
      const url = mediaUrl(item);
      return url ? [{ project, media: item, url }] : [];
    });
    return media.filter((item, index, items) => items.findIndex(
      (candidate) => candidate.url === item.url,
    ) === index);
  });

  function isVideo(media: Media | undefined) {
    if (!media) return false;
    if (media.mime?.startsWith("video/")) return true;
    return /\.(mp4|webm|mov|m4v|ogv)(?:\?|$)/i.test(media.url ?? "");
  }

  useEffect(() => () => filterRequestRef.current?.abort(), []);

  async function selectVehicle(vehicleSlug: string) {
    filterRequestRef.current?.abort();
    setLightboxIndex(null);
    setSelectedVehicle(vehicleSlug);
    setPage(1);
    setError("");

    if (!vehicleSlug) {
      setProjects(initialProjects);
      setHasMore(initialProjects.length === 20);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    filterRequestRef.current = controller;
    setProjects([]);
    setHasMore(false);
    setIsLoading(true);

    try {
      const response = await fetch(
        `/api/foto-albom?page=1&vehicleSlug=${encodeURIComponent(vehicleSlug)}`,
        { signal: controller.signal },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof payload === "object" && payload !== null && "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Rasmlarni yuklab bo‘lmadi.";
        throw new Error(message);
      }
      if (
        typeof payload !== "object" ||
        payload === null ||
        !("projects" in payload) ||
        !Array.isArray(payload.projects)
      ) {
        throw new Error("Fotoalbom javobining formati noto‘g‘ri.");
      }
      const nextProjects = entries<Project>(payload.projects);
      setProjects(nextProjects);
      setHasMore(nextProjects.length === 20);
    } catch (loadError) {
      if (loadError instanceof Error && loadError.name !== "AbortError") {
        setError(loadError.message);
      }
    } finally {
      if (!controller.signal.aborted) setIsLoading(false);
    }
  }

  const loadNextPage = useCallback(async () => {
    if (isLoading || !hasMore) return;
    setIsLoading(true);
    setError("");
    const nextPage = page + 1;
    const controller = new AbortController();
    filterRequestRef.current = controller;
    try {
      const params = new URLSearchParams({ page: String(nextPage) });
      if (selectedVehicle) params.set("vehicleSlug", selectedVehicle);
      const response = await fetch(`/api/foto-albom?${params.toString()}`, {
        signal: controller.signal,
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof payload === "object" && payload !== null && "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Keyingi rasmlarni yuklab bo‘lmadi.";
        throw new Error(message);
      }
      if (
        typeof payload !== "object" ||
        payload === null ||
        !("projects" in payload) ||
        !Array.isArray(payload.projects)
      ) {
        throw new Error("Fotoalbom javobining formati noto‘g‘ri.");
      }
      const nextProjects = entries<Project>(payload.projects);
      setProjects((current) => [...current, ...nextProjects]);
      setPage(nextPage);
      setHasMore(nextProjects.length === 20);
    } catch (loadError) {
      if (loadError instanceof Error && loadError.name !== "AbortError") {
        setError(loadError.message);
      }
    } finally {
      if (!controller.signal.aborted) setIsLoading(false);
    }
  }, [hasMore, isLoading, page, selectedVehicle]);

  useEffect(() => {
    if (lightboxIndex === null) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setLightboxIndex(null);
      if (event.key === "ArrowLeft") {
        setLightboxIndex((current) =>
          current === null
            ? null
            : (current - 1 + albumMedia.length) % albumMedia.length,
        );
      }
      if (event.key === "ArrowRight") {
        setLightboxIndex((current) =>
          current === null ? null : (current + 1) % albumMedia.length,
        );
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [lightboxIndex, albumMedia.length]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || isLoading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadNextPage();
      },
      { rootMargin: "300px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, isLoading, loadNextPage]);

  return (
    <>
      <div className="album-filters" role="group" aria-label="Avtomobil modeli bo‘yicha saralash">
        <button
          type="button"
          className={!selectedVehicle ? "album-filter album-filter-active" : "album-filter"}
          aria-pressed={!selectedVehicle}
          onClick={() => void selectVehicle("")}
        >
          Hammasi
        </button>
        {vehicleOptions.map((vehicle) => (
          <button
            type="button"
            key={vehicle.slug}
            className={selectedVehicle === vehicle.slug ? "album-filter album-filter-active" : "album-filter"}
            aria-pressed={selectedVehicle === vehicle.slug}
            onClick={() => void selectVehicle(vehicle.slug)}
          >
            {vehicle.name}
          </button>
        ))}
      </div>

      {projects.length > 0 ? (
        <div className="album-grid">
          {imageProjects.map(({ project, image }) => {
            return (
              <button
                type="button"
                className="album-card"
                key={project.documentId ?? project.id}
                aria-label={`${project.vehicle?.name ?? "Avtomobil"} — ${project.title} rasmini kattalashtirib ko‘rish`}
                onClick={() => {
                  const mediaIndex = albumMedia.findIndex(
                    (item) => item.project.documentId === project.documentId &&
                      item.url === image,
                  );
                  setLightboxIndex(mediaIndex >= 0 ? mediaIndex : 0);
                }}
              >
                <Image
                  src={image}
                  alt={`${project.vehicle?.name ?? "Avtomobil"} — ${project.title}, bajarilgan ish`}
                  width={720}
                  height={540}
                  unoptimized
                  loading="lazy"
                />
                <div className="album-card-caption">
                  <strong>{project.vehicle?.name ?? "Avtomobil"}</strong>
                  <span>{project.title}</span>
                </div>
              </button>
            );
          })}
        </div>
      ) : !isLoading && !error ? (
        <p className="album-empty">Bu avtomobil modeli uchun chexol rasmlari hozircha yo‘q.</p>
      ) : null}

      {error && <p className="album-error" role="alert">{error}</p>}
      {isLoading && <p className="album-loading" role="status">Rasmlar yuklanmoqda…</p>}
      {hasMore && <div className="album-sentinel" ref={sentinelRef} aria-hidden="true" />}
      {!hasMore && projects.length > 0 && (
        <p className="album-end">Barcha rasmlarni ko‘rdingiz.</p>
      )}
      {error && (selectedVehicle || hasMore) && (
        <button
          type="button"
          className="button album-retry"
          onClick={() => void (selectedVehicle ? selectVehicle(selectedVehicle) : loadNextPage())}
        >
          Qayta urinish
        </button>
      )}
      {lightboxIndex !== null && albumMedia[lightboxIndex] && (
        <div
          className="media-backdrop album-lightbox-backdrop"
        >
          <section
            className="album-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="Fotoalbom rasmini kattalashtirib ko‘rish"
          >
            <button
              type="button"
              className="media-close"
              aria-label="Yopish"
              onClick={() => setLightboxIndex(null)}
            >
              ×
            </button>
            {albumMedia.length > 1 && (
              <button
                type="button"
                className="album-lightbox-nav album-lightbox-previous"
                aria-label="Oldingi rasm"
                onClick={() =>
                  setLightboxIndex((lightboxIndex - 1 + albumMedia.length) % albumMedia.length)
                }
              >
                ‹
              </button>
            )}
            {isVideo(albumMedia[lightboxIndex].media) ? (
              <video
                className="album-lightbox-video"
                src={albumMedia[lightboxIndex].url}
                controls
                autoPlay
                playsInline
              />
            ) : (
              <Image
                className="album-lightbox-image"
                src={albumMedia[lightboxIndex].url}
                alt={`${albumMedia[lightboxIndex].project.vehicle?.name ?? "Avtomobil"} — ${albumMedia[lightboxIndex].project.title}`}
                width={1600}
                height={1200}
                unoptimized
                priority
              />
            )}
            {albumMedia.length > 1 && (
              <button
                type="button"
                className="album-lightbox-nav album-lightbox-next"
                aria-label="Keyingi rasm"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % albumMedia.length)}
              >
                ›
              </button>
            )}
            <div className="album-lightbox-caption">
              <strong>{albumMedia[lightboxIndex].project.vehicle?.name ?? "Avtomobil"}</strong>
              <span>{albumMedia[lightboxIndex].project.title}</span>
              <small>{lightboxIndex + 1} / {albumMedia.length}</small>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
