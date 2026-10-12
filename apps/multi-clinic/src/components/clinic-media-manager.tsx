"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { cropRectangle } from "@/lib/media/crop";
type Item = {
  id: string;
  alt: string;
  decorative: boolean;
  status: "pending_review" | "approved" | "rejected";
  reviewReason: string | null;
};
const labels = {
  pending_review: "در انتظار بررسی",
  approved: "تأیید شده",
  rejected: "رد شده",
};
export function ClinicMediaManager({
  clinicId,
  items,
}: {
  clinicId: string;
  items: Item[];
}) {
  const router = useRouter(),
    id = useId(),
    canvas = useRef<HTMLCanvasElement>(null),
    cropReady = useRef(false);
  const [file, setFile] = useState<File | null>(null),
    [url, setUrl] = useState(""),
    [crop, setCrop] = useState(false),
    [zoom, setZoom] = useState(1),
    [x, setX] = useState(50),
    [y, setY] = useState(50),
    [alt, setAlt] = useState(""),
    [decorative, setDecorative] = useState(false),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState(""),
    [replaceId, setReplaceId] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    if (!url || !crop) return;
    cropReady.current = false;
    let active = true;
    const image = new globalThis.Image();
    image.onload = () => {
      if (!active || !canvas.current) return;
      const rect = cropRectangle(
        image.naturalWidth,
        image.naturalHeight,
        zoom,
        x,
        y,
      );
      const node = canvas.current;
      node.width = node.height = Math.min(1600, Math.round(rect.size));
      node
        .getContext("2d")
        ?.drawImage(
          image,
          rect.x,
          rect.y,
          rect.size,
          rect.size,
          0,
          0,
          node.width,
          node.height,
        );
      cropReady.current = true;
    };
    image.src = url;
    return () => {
      active = false;
    };
  }, [url, crop, zoom, x, y]);
  async function mutate(body: Record<string, unknown>) {
    const response = await fetch(`/api/clinics/${clinicId}/media`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error();
    return response.json();
  }
  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file || pending) return;
    setPending(true);
    setMessage("در حال بارگذاری…");
    try {
      let blob: Blob = file;
      if (crop && !cropReady.current) throw new Error();
      if (crop && canvas.current) {
        blob = await new Promise<Blob>((resolve, reject) =>
          canvas.current!.toBlob(
            (value) => (value ? resolve(value) : reject()),
            "image/jpeg",
            0.9,
          ),
        );
      }
      if (blob.size > 5242880) throw new Error();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject();
        reader.readAsDataURL(blob);
      });
      await mutate({
        base64,
        contentType: blob.type,
        alt,
        decorative,
        replaceMediaId: replaceId || undefined,
      });
      setMessage("تصویر ذخیره شد و در انتظار بازبینی است.");
      setFile(null);
      setUrl("");
      setReplaceId("");
      router.refresh();
    } catch {
      setMessage("تصویر ذخیره نشد. نوع، اندازه، سهمیه و ارتباط را بررسی کنید.");
    } finally {
      setPending(false);
    }
  }
  async function remove(mediaId: string) {
    setPending(true);
    try {
      await mutate({ action: "delete", mediaId });
      setMessage("تصویر حذف شد.");
      router.refresh();
    } catch {
      setMessage("حذف انجام نشد.");
    } finally {
      setPending(false);
    }
  }
  return (
    <article className="entry-card">
      <h2>تصویرهای عمومی کلینیک</h2>
      <p>
        JPEG، PNG یا WebP، حداکثر ۵ MiB برای هر فایل. سقف هر کلینیک ۲۰ تصویر و
        ۵۰ MiB است. انتشار تنها پس از تأیید تصویر و پروفایل انجام می‌شود.
      </p>
      <form className="api-form" onSubmit={upload} aria-busy={pending}>
        <label htmlFor={`${id}-file`}>انتخاب تصویر</label>
        <input
          id={`${id}-file`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={pending}
          onChange={(e) => {
            const selected = e.target.files?.[0] ?? null;
            if (selected && selected.size > 5242880) {
              setMessage("حجم فایل بیشتر از ۵ MiB است.");
              setFile(null);
              setUrl("");
            } else {
              setFile(selected);
              setUrl(selected ? URL.createObjectURL(selected) : "");
              cropReady.current = false;
              setMessage("");
            }
          }}
        />
        {file && url && (
          <>
            <label>
              <input
                type="checkbox"
                checked={crop}
                onChange={(e) => setCrop(e.target.checked)}
              />
              برش مربعی تصویر
            </label>
            {crop ? (
              <>
                <canvas
                  ref={canvas}
                  className="media-preview"
                  role="img"
                  aria-label="پیش‌نمایش برش"
                />
                {[
                  ["بزرگ‌نمایی", zoom, setZoom, 1, 3, 0.1],
                  ["جای افقی", x, setX, 0, 100, 1],
                  ["جای عمودی", y, setY, 0, 100, 1],
                ].map(([label, value, setter, min, max, step], i) => (
                  <label key={i}>
                    {String(label)}
                    <input
                      type="range"
                      min={Number(min)}
                      max={Number(max)}
                      step={Number(step)}
                      value={Number(value)}
                      onChange={(e) =>
                        (setter as (value: number) => void)(
                          Number(e.target.value),
                        )
                      }
                    />
                  </label>
                ))}
              </>
            ) : (
              <Image
                unoptimized
                width={400}
                height={300}
                className="media-preview"
                src={url}
                alt="پیش‌نمایش تصویر انتخاب‌شده"
              />
            )}
          </>
        )}
        <label htmlFor={`${id}-alt`}>
          متن جایگزین تصویر (برای تصویر معنادار اجباری)
        </label>
        <input
          id={`${id}-alt`}
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          maxLength={300}
          required={!decorative}
          disabled={pending}
        />
        <label>
          <input
            type="checkbox"
            checked={decorative}
            onChange={(e) => setDecorative(e.target.checked)}
            disabled={pending}
          />
          تصویر صرفاً تزئینی است
        </label>
        <label htmlFor={`${id}-replace`}>تصویر تازه یا جایگزینی</label>
        <select
          id={`${id}-replace`}
          value={replaceId}
          onChange={(e) => setReplaceId(e.target.value)}
        >
          <option value="">افزودن تصویر تازه</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.alt || "تزئینی"} · {labels[item.status]}
            </option>
          ))}
        </select>
        <button className="button" disabled={pending || !file}>
          {pending ? "در حال ذخیره…" : "ذخیره برای بازبینی"}
        </button>
      </form>
      <p role="status" aria-live="polite">
        {message}
      </p>
      {items.length ? (
        <ul className="media-list">
          {items.map((item) => (
            <li key={item.id}>
              <Image
                unoptimized
                width={400}
                height={300}
                className="media-preview"
                src={`/api/clinics/${clinicId}/media/${item.id}/preview`}
                alt={item.decorative ? "" : item.alt}
              />
              <p>
                {labels[item.status]}
                {item.reviewReason && ` · ${item.reviewReason}`}
              </p>
              <button
                className="button"
                type="button"
                onClick={() => void remove(item.id)}
                disabled={pending}
              >
                حذف {item.alt || "تصویر تزئینی"}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>هنوز تصویری ثبت نشده است.</p>
      )}
    </article>
  );
}
