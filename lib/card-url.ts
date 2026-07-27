// 参加者に渡すNTAGへ書き込む「リプレイURL」(3D Ball 側で開く受付情報つきURL)の組み立て。
// lib/payload.ts と同じく Node.js(Buffer)依存を持たない純粋モジュールなので、
// サーバー(NDEF書込)とクライアント(発行前のプレビュー表示)の双方から import できる。

import type { TicketPayload } from "./payload";

/** 3D Ball 側のリプレイ画面パス。クエリ名(rt/rn/rs)と併せて別リポジトリとの契約。 */
const REPLAY_PATH = "/replay";

/**
 * 未設定時のフォールバック先。localhost にはフォールバックしない:
 * 設定漏れに気付かないままカードを焼くと、会場で開けない上にカードの回収・再書込が
 * 事実上不可能になるため、常に本番URLへ倒す。
 */
const DEFAULT_REPLAY_BASE_URL = "https://ted-stem-cards-ten.vercel.app";

// process.env.NEXT_PUBLIC_* は Next.js のビルド時に文字列リテラルへ静的置換される。
// 置換対象は「ドット記法の直接参照」だけなので、process.env[key] のような動的アクセスや
// 分割代入では置換されず、クライアント側で undefined になる。必ずこの形で直接参照する。
const RAW_REPLAY_BASE_URL = process.env.NEXT_PUBLIC_REPLAY_BASE_URL;

function resolveBaseUrl(): string {
  const raw = RAW_REPLAY_BASE_URL?.trim();
  // スキームが無いと URIレコードの識別子コードが 0x00 になり、スマホがURLとして
  // 解釈できない(何も開かない)。誤設定は既定値へ倒す。
  if (!raw || !/^https?:\/\//i.test(raw)) {
    if (raw) {
      console.warn(
        `[card-url] NEXT_PUBLIC_REPLAY_BASE_URL が http(s):// で始まっていません: "${raw}". 既定値を使用します。`
      );
    }
    return DEFAULT_REPLAY_BASE_URL;
  }
  return raw.replace(/\/+$/, ""); // 末尾スラッシュを除去("...app//replay" を防ぐ)
}

const REPLAY_BASE_URL = resolveBaseUrl();

/**
 * 文字列を base64url(パディング無し)へ変換する。
 * btoa() は Latin-1(コードポイント0-255)しか受け付けないため、TextEncoder で
 * UTF-8バイト列にしてから、1バイト=1文字のLatin-1文字列へ組み替えて渡す
 * (btoa(name) を直接呼ぶと日本語で InvalidCharacterError になる)。
 */
export function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let latin1 = "";
  for (const byte of bytes) latin1 += String.fromCharCode(byte);
  return btoa(latin1).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * 受付情報を載せたリプレイURLを組み立てる。
 *   {base}/replay?rt=<整理番号>&rn=<氏名のbase64url>&rs=<時間枠キー>
 * 氏名が空(「準備」段階で未受付)のときは rn を付けない。3D Ball 側はこれを見て
 * 氏名行を非表示にする(空文字の rn を送ると空欄が表示されてしまう)。
 * 時間枠ラベルは 3D Ball 側が持っていないため送らない(rs キーのみ)。
 */
export function buildReceptionUrl(payload: TicketPayload): string {
  const params = [`rt=${encodeURIComponent(payload.t)}`];
  if (payload.n !== "") params.push(`rn=${toBase64Url(payload.n)}`);
  params.push(`rs=${encodeURIComponent(payload.s)}`);
  return `${REPLAY_BASE_URL}${REPLAY_PATH}?${params.join("&")}`;
}
