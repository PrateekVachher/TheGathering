import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Camera,
  Download,
  ImagePlus,
  LockKeyhole,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import { api } from "./use-room";
import {
  MAX_PHOTO_BYTES,
  type CameraAlbumPage,
  type CameraPhoto,
} from "../shared/camera";
import "./camera.css";

const managementStorage = "gathering:camera:management";
function initialManagement() {
  const imported = new URLSearchParams(location.hash.slice(1)).get("manage");
  if (imported) return { key: imported, error: "", imported: true };
  try {
    return {
      key: localStorage.getItem(managementStorage) ?? "",
      error: "",
      imported: false,
    };
  } catch {
    return {
      key: "",
      error:
        "This browser cannot remember a management key. You can still enter it for this visit.",
      imported: false,
    };
  }
}
const media = (photo: CameraPhoto, part: "original" | "preview") =>
  `/api/camera/photos/${photo.id}/${part}`;
function bytes(value: number) {
  return value >= 1024 ** 3
    ? `${(value / 1024 ** 3).toFixed(1)} GB`
    : `${(value / 1024 ** 2).toFixed(1)} MB`;
}
function when(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
async function readAlbum(target: number, signal?: AbortSignal) {
  const photos: CameraPhoto[] = [];
  let cursor: string | null = null;
  let first: CameraAlbumPage | undefined;
  do {
    const page: CameraAlbumPage = await api<CameraAlbumPage>(
      `/api/camera${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
    );
    first ??= page;
    photos.push(...page.photos);
    cursor = page.nextCursor;
  } while (cursor && photos.length < target && !signal?.aborted);
  return { photos, album: { ...first!, nextCursor: cursor } };
}
export function CameraLink() {
  return (
    <a
      className="nav-join camera-nav-link"
      href="/camera"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Open party camera (new tab)"
    >
      <Camera size={17} />
      <span>Camera</span>
    </a>
  );
}
function CameraArt() {
  return (
    <svg
      className="camera-illustration"
      viewBox="0 0 480 300"
      role="img"
      aria-label="An illustrated disposable party camera"
    >
      <path d="M92 80 350 57l42 183-280 20Z" fill="#b9a98b" opacity=".18" />
      <g transform="rotate(-7 240 150)">
        <rect
          x="72"
          y="58"
          width="336"
          height="190"
          rx="28"
          fill="#d9b560"
          stroke="#483447"
          strokeWidth="3"
        />
        <path
          d="M72 119h336v85H72Z"
          fill="#8d9f85"
          stroke="#483447"
          strokeWidth="3"
        />
        <rect
          x="108"
          y="41"
          width="65"
          height="19"
          rx="7"
          fill="#b24d60"
          stroke="#483447"
          strokeWidth="3"
        />
        <rect
          x="103"
          y="78"
          width="68"
          height="24"
          rx="5"
          fill="#fff3cf"
          stroke="#483447"
          strokeWidth="3"
        />
        <path
          d="m113 83 11 15m3-15 11 15m4-15 11 15"
          stroke="#d4c7a8"
          strokeWidth="4"
        />
        <circle
          cx="265"
          cy="159"
          r="77"
          fill="#3c3542"
          stroke="#fff1d2"
          strokeWidth="9"
        />
        <circle
          cx="265"
          cy="159"
          r="55"
          fill="#768a83"
          stroke="#161d2a"
          strokeWidth="8"
        />
        <circle cx="265" cy="159" r="33" fill="#283344" />
        <circle cx="251" cy="145" r="13" fill="#c6d9cd" opacity=".65" />
        <rect
          x="345"
          y="83"
          width="37"
          height="25"
          rx="6"
          fill="#fff3cf"
          stroke="#483447"
          strokeWidth="3"
        />
        <text
          x="109"
          y="231"
          fill="#483447"
          fontSize="13"
          fontFamily="monospace"
          letterSpacing="3"
        >
          GOOD COMPANY FILM CO.
        </text>
      </g>
      <path
        d="m418 41 5-15 5 15 15 5-15 5-5 15-5-15-15-5ZM48 207l3-10 3 10 10 3-10 3-3 10-3-10-10-3Z"
        fill="#ae7d49"
      />
    </svg>
  );
}
async function preview(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(
      1,
      1280 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context)
      throw new Error("Browsing previews are unavailable in this browser.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(
                new Error("This photo could not create a browsing preview."),
              ),
        "image/jpeg",
        0.82,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
class UploadError extends Error {
  constructor(
    message: string,
    public status = 0,
    public retryAfter = 5,
  ) {
    super(message);
  }
}
function uploadPhoto(
  id: string,
  file: File,
  thumbnail: Blob | undefined,
  uploader: string,
  progress: (percent: number) => void,
) {
  return new Promise<CameraPhoto>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/camera/photos");
    request.timeout = 300000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        progress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () =>
      reject(
        new UploadError(
          "Connection lost. Retry to save the same photo without making a duplicate.",
        ),
      );
    request.ontimeout = () =>
      reject(
        new UploadError(
          "Saving took too long. Keep this tab open and retry the original.",
        ),
      );
    request.onload = () => {
      try {
        const value = JSON.parse(request.responseText);
        if (request.status >= 200 && request.status < 300)
          resolve(value as CameraPhoto);
        else
          reject(
            new UploadError(
              typeof value.error === "string"
                ? value.error
                : `Upload failed (${request.status}).`,
              request.status,
              Number(request.getResponseHeader("Retry-After")) || 5,
            ),
          );
      } catch {
        reject(
          new UploadError(
            `The photo server returned an unexpected response (${request.status}). Retry the original.`,
          ),
        );
      }
    };
    const form = new FormData();
    form.append("id", id);
    form.append("uploader", uploader);
    form.append("original", file, file.name);
    if (thumbnail) form.append("preview", thumbnail, "preview.jpg");
    request.send(form);
  });
}
async function managementRequest<T>(
  key: string,
  path: string,
  method = "GET",
): Promise<T | undefined> {
  const response = await fetch(`/api/camera${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    const value = (await response.json()) as { error?: string };
    throw new Error(
      value.error ?? `Camera management failed (${response.status}).`,
    );
  }
  return response.status === 204 ? undefined : ((await response.json()) as T);
}
interface QueuedPhoto {
  id: string;
  file: File;
  progress: number;
  status: "waiting" | "uploading" | "saved" | "error";
  message: string;
}
function PhotoPreview({ photo }: { photo: CameraPhoto }) {
  const [failed, setFailed] = useState(false);
  return photo.hasPreview && !failed ? (
    <img
      src={media(photo, "preview")}
      alt={`Photo shared by ${photo.uploader || "a guest"}`}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  ) : (
    <div className="camera-preview-missing">
      <Camera size={38} />
      <strong>{photo.contentType.split("/")[1].toUpperCase()} original</strong>
      <span>
        {failed
          ? "Preview could not load. Refresh the album or download the original."
          : "No browsing preview for this format. The original is available below."}
      </span>
    </div>
  );
}
function PhotoViewer({
  photo,
  manager,
  remove,
  close,
}: {
  photo: CameraPhoto;
  manager: boolean;
  remove: (id: string) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="camera-viewer"
      aria-label="Photo viewer"
      onClose={close}
    >
      <button className="camera-close" aria-label="Close photo" onClick={close}>
        <X size={22} />
      </button>
      <div className="camera-viewer-picture">
        <PhotoPreview photo={photo} />
      </div>
      <div className="camera-viewer-info">
        <div>
          <p className="eyebrow">
            {photo.uploader || "A little anonymous magic"}
          </p>
          <h2>{photo.filename}</h2>
          <p>
            {when(photo.createdAt)} &middot; {bytes(photo.bytes)} original
          </p>
        </div>
        <a className="button primary" href={media(photo, "original")}>
          <Download size={17} /> Download original
        </a>
        {manager && (
          <button className="button subtle" onClick={() => remove(photo.id)}>
            <Trash2 size={16} /> Delete for everyone
          </button>
        )}
        <small>
          This is a browsing preview. Downloads contain the unchanged original
          file, including its embedded metadata.
        </small>
      </div>
    </dialog>
  );
}
export default function CameraPage({ brand }: { brand: ReactNode }) {
  const [album, setAlbum] = useState<CameraAlbumPage | null>(null);
  const [photos, setPhotos] = useState<CameraPhoto[]>([]);
  const [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState("");
  const [queue, setQueue] = useState<QueuedPhoto[]>([]),
    [busy, setBusy] = useState(false);
  const [uploader, setUploader] = useState(""),
    [selected, setSelected] = useState<CameraPhoto | null>(null);
  const [shareOpen, setShareOpen] = useState(false),
    [qr, setQr] = useState(""),
    [shareError, setShareError] = useState("");
  const [managementInitial] = useState(initialManagement);
  const [key, setKey] = useState(managementInitial.key),
    [keyDraft, setKeyDraft] = useState(""),
    [manager, setManager] = useState(false);
  const [manageError, setManageError] = useState(managementInitial.error),
    [deleting, setDeleting] = useState(false);
  const [managementAttempt, setManagementAttempt] = useState(0);
  const [pending, setPending] = useState<
    { id: string; filename: string; status: string }[]
  >([]);
  const cameraInput = useRef<HTMLInputElement>(null),
    pickerInput = useRef<HTMLInputElement>(null);
  const loadedTarget = useRef(24),
    requestVersion = useRef(0);
  const refreshing = useRef(false);
  const lifecycle = useRef<AbortController | null>(null);
  const refresh = useCallback((target = loadedTarget.current) => {
    const version = ++requestVersion.current;
    const lifetime = lifecycle.current?.signal;
    refreshing.current = true;
    return readAlbum(target, lifetime)
      .then(({ photos: all, album: next }) => {
        if (version !== requestVersion.current || lifetime?.aborted) return;
        loadedTarget.current = target;
        setPhotos(all);
        setAlbum(next);
        setLoadError("");
        setSelected((current) =>
          current && !all.some((p) => p.id === current.id) ? null : current,
        );
      })
      .catch((error: unknown) => {
        if (version === requestVersion.current && !lifetime?.aborted)
          setLoadError(
            error instanceof Error
              ? error.message
              : "The shared album could not load.",
          );
      })
      .finally(() => {
        if (version === requestVersion.current && !lifetime?.aborted) {
          setLoading(false);
          refreshing.current = false;
        }
      });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && !refreshing.current)
        void refresh();
    }, 5000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [refresh]);
  useEffect(() => {
    if (managementInitial.imported)
      history.replaceState(null, "", location.pathname + location.search);
    const importKey = () => {
      const imported = new URLSearchParams(location.hash.slice(1)).get(
        "manage",
      );
      if (!imported) return;
      setManager(false);
      setKey(imported);
      setManagementAttempt((value) => value + 1);
      history.replaceState(null, "", location.pathname + location.search);
    };
    window.addEventListener("hashchange", importKey);
    return () => window.removeEventListener("hashchange", importKey);
  }, [managementInitial.imported]);
  useEffect(() => {
    if (!key) return;
    let active = true;
    void managementRequest<{ pending: typeof pending }>(key, "/manage")
      .then((result) => {
        if (!active) return;
        if (!result)
          throw new Error(
            "The camera did not return its management status. Retry unlocking.",
          );
        setManager(true);
        setPending(result.pending);
        setManageError("");
        try {
          localStorage.setItem(managementStorage, key);
        } catch {
          setManageError(
            "Management is unlocked for this visit, but this browser cannot save the key. Keep your private recovery link.",
          );
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setManager(false);
          setManageError(
            error instanceof Error
              ? error.message
              : "Management could not unlock.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [key, managementAttempt]);
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);
  useEffect(() => {
    if (!shareOpen) return;
    void QRCode.toDataURL(`${location.origin}/camera`, {
      width: 440,
      margin: 2,
      color: { dark: "#3d3040", light: "#fffbf1" },
    })
      .then(setQr)
      .catch((error: unknown) =>
        setShareError(
          error instanceof Error
            ? error.message
            : "The camera QR could not be created.",
        ),
      );
  }, [shareOpen]);
  function update(id: string, changes: Partial<QueuedPhoto>) {
    setQueue((current) =>
      current.map((item) => (item.id === id ? { ...item, ...changes } : item)),
    );
  }
  async function save(items: QueuedPhoto[]) {
    setBusy(true);
    for (const item of items) {
      update(item.id, { status: "uploading", progress: 0, message: "" });
      try {
        if (item.file.size > MAX_PHOTO_BYTES)
          throw new Error("This original is over the 100 MB per-photo limit.");
        let thumbnail: Blob | undefined;
        try {
          thumbnail = await preview(item.file);
        } catch {
          update(item.id, {
            message:
              "No device preview for this format. Saving the unchanged original.",
          });
        }
        let photo: CameraPhoto | undefined;
        for (let attempt = 0; attempt < 4; attempt++) {
          try {
            photo = await uploadPhoto(
              item.id,
              item.file,
              thumbnail,
              uploader.trim(),
              (percent) => update(item.id, { progress: percent }),
            );
            break;
          } catch (error) {
            if (
              !(error instanceof UploadError) ||
              error.status !== 429 ||
              attempt === 3
            )
              throw error;
            update(item.id, {
              message:
                "Other guests are saving photos. Your original is queued; please keep this tab open.",
            });
            await new Promise((resolve) =>
              setTimeout(
                resolve,
                Math.min(30, Math.max(1, error.retryAfter)) * 1000,
              ),
            );
          }
        }
        if (!photo)
          throw new Error(
            "The photo did not finish saving. Retry the original.",
          );
        update(item.id, {
          status: "saved",
          progress: 100,
          message: photo.hasPreview
            ? "Original saved. Ready for everyone."
            : "Original saved without a browsing preview. Full-resolution download is available.",
        });
        await refresh();
      } catch (error) {
        update(item.id, {
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "The original could not save. Retry this photo.",
        });
      }
    }
    setBusy(false);
  }
  function choose(files: FileList | null) {
    if (!files?.length) return;
    const items: QueuedPhoto[] = Array.from(files, (file) => ({
      id: crypto.randomUUID(),
      file,
      progress: 0,
      status: "waiting",
      message: "",
    }));
    setQueue((current) => [...current, ...items]);
    void save(items);
  }
  async function remove(id?: string) {
    if (
      !confirm(
        id
          ? "Delete this original and its preview for everyone?"
          : "Delete every original in the shared album? Finish your downloads first. This cannot be undone.",
      )
    )
      return;
    setDeleting(true);
    setManageError("");
    try {
      await managementRequest(key, id ? `/photos/${id}` : "/photos", "DELETE");
      setSelected(null);
      await refresh();
    } catch (error) {
      setManageError(
        error instanceof Error
          ? error.message
          : "Deletion did not finish. Retry to remove the remaining files.",
      );
    } finally {
      try {
        const state = await managementRequest<{ pending: typeof pending }>(
          key,
          "/manage",
        );
        if (state) setPending(state.pending);
        else setManageError(current => `${current ? `${current} ` : ""}Cleanup status is unavailable. Reload camera management to retry.`);
      } catch {
        setManageError(
          (current) =>
            `${current ? `${current} ` : ""}Cleanup status could not refresh. Reload camera management to retry.`,
        );
      }
      setDeleting(false);
    }
  }
  return (
    <div className="site-shell camera-page">
      <header className="masthead">
        {brand}
        <nav className="camera-page-nav">
          <a className="text-link" href="/">
            Game lounge
          </a>
          <button
            className="button subtle"
            onClick={() => setShareOpen(!shareOpen)}
          >
            <Share2 size={16} /> Share camera
          </button>
        </nav>
      </header>
      <main>
        <section className="camera-hero">
          <div>
            <p className="eyebrow">THE GATHERING &middot; OUR SHARED ROLL</p>
            <h1>
              Keep the night.
              <br />
              <em>Every point of view.</em>
            </h1>
            <p className="camera-hero-copy">
              A little disposable-camera magic. None of the disposable quality.
              Take a photo, pass the camera around, and keep the original.
            </p>
            <div className="camera-hero-pills">
              <span>One album for everyone</span>
              <span>Original files, unchanged</span>
              <span>No game or account needed</span>
            </div>
          </div>
          <CameraArt />
        </section>
        {shareOpen && (
          <section className="camera-share" aria-label="Share the camera">
            {qr && (
              <img
                src={qr}
                alt="Scan to open the shared party camera"
                width={180}
                height={180}
              />
            )}
            <div>
              <p className="eyebrow">PASS IT AROUND</p>
              <h2>Every guest. Every angle.</h2>
              <p>
                Anyone who opens this app can view, upload and download the
                shared photos.
              </p>
              <code>{location.origin}/camera</code>
              <button
                className="button"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(`${location.origin}/camera`)
                    .then(() => setShareError("Camera link copied."))
                    .catch(() =>
                      setShareError(
                        "Copy the camera address shown above; the clipboard was unavailable.",
                      ),
                    );
                }}
              >
                Copy camera link
              </button>
              {shareError && <p role="status">{shareError}</p>}
            </div>
          </section>
        )}
        <section className="camera-capture" aria-label="Take or add photos">
          <div>
            <p className="eyebrow">YOU HAD TO BE THERE. NOW EVERYONE CAN BE.</p>
            <h2>Your phone. Our memories.</h2>
            <p>
              Use your native camera for the resolution your phone provides, or
              add original files from your library. Selecting photos shares them
              immediately with everyone who can open this app.
            </p>
            <label className="camera-name">
              Your name <span>(optional)</span>
              <input
                maxLength={40}
                value={uploader}
                onChange={(event) => setUploader(event.target.value)}
                placeholder="Who was behind the lens?"
              />
            </label>
          </div>
          <div className="camera-shutter-actions">
            <input
              ref={cameraInput}
              className="camera-file-input"
              type="file"
              accept="image/*"
              capture="environment"
              aria-label="Take a full-resolution photo"
              onChange={(event) => {
                choose(event.currentTarget.files);
                event.currentTarget.value = "";
              }}
            />
            <input
              ref={pickerInput}
              className="camera-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif,.heic,.heif"
              multiple
              aria-label="Add original photos"
              onChange={(event) => {
                choose(event.currentTarget.files);
                event.currentTarget.value = "";
              }}
            />
            <button
              className="camera-shutter"
              aria-label={busy ? "Saving originals" : "Take a photo"}
              disabled={busy}
              onClick={() => cameraInput.current?.click()}
            >
              <Camera size={28} />
              <strong>{busy ? "Saving originals..." : "Take a photo"}</strong>
              <span>Native camera. Full-size memories.</span>
            </button>
            <button
              className="button"
              disabled={busy}
              onClick={() => pickerInput.current?.click()}
            >
              <ImagePlus size={18} /> Add photos from your library
            </button>
            <small>
              JPG, PNG, WebP, HEIC and AVIF &middot; up to 100 MB each. Browsing
              previews are smaller; downloads are never downscaled. Keep this
              tab open while saving.
            </small>
          </div>
        </section>
        {queue.length > 0 && (
          <section className="camera-upload-list" aria-label="Photo uploads">
            <div>
              <h2>Your camera roll</h2>
              {!busy && (
                <button
                  className="text-link"
                  onClick={() =>
                    setQueue((current) =>
                      current.filter((p) => p.status !== "saved"),
                    )
                  }
                >
                  Clear saved uploads
                </button>
              )}
            </div>
            {queue.map((item) => (
              <article
                key={item.id}
                className={`camera-upload camera-upload-${item.status}`}
              >
                <div>
                  <strong>{item.file.name}</strong>
                  <span>
                    {bytes(item.file.size)} &middot;{" "}
                    {item.status === "uploading"
                      ? item.progress === 100
                        ? "Original received. Finishing the save..."
                        : `${item.progress}% uploaded`
                      : item.status}
                  </span>
                  <p role={item.status === "error" ? "alert" : "status"}>
                    {item.message}
                  </p>
                </div>
                {item.status === "uploading" && (
                  <progress
                    max={100}
                    value={item.progress}
                    aria-label={`Saving ${item.file.name}`}
                  />
                )}
                {item.status === "error" && (
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() => void save([item])}
                  >
                    Retry original
                  </button>
                )}
              </article>
            ))}
          </section>
        )}
        <section className="camera-gallery" aria-label="Shared photo album">
          <div className="camera-gallery-heading">
            <div>
              <p className="eyebrow">THE MOMENTS BETWEEN THE GAMES</p>
              <h2>
                Everybody's <em>camera roll.</em>
              </h2>
              <p>
                {album
                  ? `${album.total} ${album.total === 1 ? "photo" : "photos"} · ${bytes(album.totalBytes)} of originals`
                  : "Opening the shared album..."}
              </p>
            </div>
            <div>
              <button className="button subtle" onClick={() => void refresh()}>
                Refresh album
              </button>
              {!!album?.total && (
                <a className="button primary" href="/api/camera/download.zip">
                  <Download size={17} /> Download album ZIP
                </a>
              )}
            </div>
          </div>
          <p className="camera-public-note">
            One shared album across the entire app. Photos appear immediately
            and stay until the camera owner deletes them. Originals include any
            metadata embedded by the camera.
          </p>
          {loadError && (
            <div className="error-box" role="alert">
              {loadError}
              <button className="button" onClick={() => void refresh()}>
                Retry album
              </button>
            </div>
          )}
          {loading && (
            <p role="status" className="camera-empty">
              Developing the view, not compressing the originals...
            </p>
          )}
          {!loading && !photos.length && !loadError && (
            <div className="camera-empty">
              <Camera size={40} />
              <h3>The best photos haven't happened yet.</h3>
              <p>
                Be the first to add one. Everyone sees the same shared roll.
              </p>
            </div>
          )}
          <div className="camera-photo-grid">
            {photos.map((photo, index) => (
              <article className="camera-photo" key={photo.id}>
                <button
                  className="camera-photo-open"
                  aria-label={`View photo ${photo.filename}`}
                  onClick={() => setSelected(photo)}
                >
                  <div className="camera-photo-image">
                    <PhotoPreview photo={photo} />
                    <span>{String(index + 1).padStart(3, "0")}</span>
                  </div>
                  <div className="camera-photo-caption">
                    <strong>
                      {photo.uploader || "A little anonymous magic"}
                    </strong>
                    <span>{when(photo.createdAt)}</span>
                  </div>
                </button>
                <div className="camera-photo-bottom">
                  <span>{bytes(photo.bytes)} original</span>
                  <a
                    href={media(photo, "original")}
                    aria-label={`Download original ${photo.filename}`}
                  >
                    <Download size={17} />
                    <span>Original</span>
                  </a>
                  {manager && (
                    <button
                      disabled={deleting}
                      aria-label={`Delete ${photo.filename}`}
                      onClick={() => void remove(photo.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {album?.nextCursor && (
            <button
              className="button camera-more"
              onClick={() => void refresh(loadedTarget.current + 24)}
            >
              More moments
            </button>
          )}
          {!!album?.total && (
            <p className="camera-download-note">
              The ZIP contains every original present when the download starts,
              not just this page. No compression or resizing is applied to the
              photo files.
            </p>
          )}
        </section>
        <details className="camera-management">
          <summary>
            <LockKeyhole size={15} />{" "}
            {manager ? "Camera management unlocked" : "Camera owner controls"}
          </summary>
          <p>
            Viewing, uploading and downloading are public to app visitors. Only
            the private management key can delete originals.
          </p>
          {manager ? (
            <div className="camera-manage-actions">
              <button
                className="button"
                disabled={deleting || (!album?.total && !pending.length)}
                onClick={() => void remove()}
              >
                <Trash2 size={16} />{" "}
                {deleting ? "Deleting originals..." : "Clear shared album"}
              </button>
              <button
                className="text-link"
                onClick={() => {
                  setKey("");
                  setKeyDraft("");
                  setManager(false);
                  try {
                    localStorage.removeItem(managementStorage);
                  } catch {
                    setManageError(
                      "This browser could not clear its saved key. Close this private browsing session to lock management.",
                    );
                  }
                }}
              >
                Lock management
              </button>
            </div>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setManager(false);
                setKey(keyDraft.trim());
                setManagementAttempt((value) => value + 1);
              }}
            >
              <label>
                Private camera management key
                <input
                  type="password"
                  autoComplete="off"
                  maxLength={200}
                  value={keyDraft}
                  onChange={(event) => setKeyDraft(event.target.value)}
                />
              </label>
              <button className="button" disabled={!keyDraft.trim()}>
                Unlock management
              </button>
            </form>
          )}
          {manageError && (
            <p className="error-box" role="alert">
              {manageError}
            </p>
          )}
          {manager && !!pending.length && (
            <div className="camera-pending">
              <h3>Unfinished saves or deletions</h3>
              <p>
                These are not visible in the shared album. Remove their stored
                files to finish cleanup.
              </p>
              {pending.map((p) => (
                <div key={p.id}>
                  <span>
                    {p.filename} &middot; {p.status}
                  </span>
                  <button
                    className="button"
                    disabled={deleting}
                    onClick={() => void remove(p.id)}
                  >
                    Finish deletion
                  </button>
                </div>
              ))}
            </div>
          )}
        </details>
      </main>
      <footer>
        <span>Made for good company.</span>
        <span>Small previews. Full-size memories.</span>
        <a href="/">Back to The Gathering</a>
      </footer>
      {selected && (
        <PhotoViewer
          key={selected.id}
          photo={selected}
          manager={manager}
          remove={(id) => void remove(id)}
          close={() => setSelected(null)}
        />
      )}
    </div>
  );
}
