import { promises as fs } from "fs";
import path from "path";

// お昼休みプレイリスト用の動画・画像アップロード先。public/ 配下だが .gitignore で除外しており、
// アップロードしたファイルが Git にコミットされる(GitHubへ push される)ことはない。
const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500MB

// SVGは埋め込みスクリプトが直接URLアクセス時に実行されうる(ストアド型XSS)ため許可しない。
const EXT_BY_MIME: Record<string, string> = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/ogg": ".ogv",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
};

const ALLOWED_EXTENSIONS = new Set([
  ...Object.values(EXT_BY_MIME),
  ".jpeg", // "image/jpeg" は拡張子的には .jpg/.jpeg どちらもあり得るため許可リストに追加
]);

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return Response.json({ error: "file が指定されていません。" }, { status: 400 });
  }

  const nameExt = path.extname(file.name).toLowerCase();
  const ext = EXT_BY_MIME[file.type] ?? (ALLOWED_EXTENSIONS.has(nameExt) ? nameExt : null);
  if (!ext) {
    return Response.json(
      { error: "対応していないファイル形式です(動画または画像のみ)。" },
      { status: 400 }
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    return Response.json({ error: "ファイルサイズが大きすぎます(500MBまで)。" }, { status: 400 });
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const filename = `${crypto.randomUUID()}${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(UPLOAD_DIR, filename), buffer);

  return Response.json({ path: `/uploads/${filename}` });
}
