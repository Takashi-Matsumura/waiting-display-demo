import { cancelIdentify, identifyNextCard } from "@/lib/nfc";

export const dynamic = "force-dynamic";

/**
 * タグに書き込まれている内容をそのまま確認する(DBとの照合は行わない)。
 * 「発行」ステップ1の識別(/api/issue/identify)と異なり、DBに整理券が
 * 見つからない・無効化されている等でもエラーにせず、読み取れた生の内容を返す。
 * 書込直後に「本当にこの内容で書けているか」を確認する検証用途。
 */
export async function POST() {
  try {
    const result = await identifyNextCard();
    return Response.json({
      success: true,
      uid: result.uid,
      raw: result.raw,
      payload: result.payload,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "読み取りに失敗しました。";
    return Response.json({ success: false, error: message }, { status: 400 });
  }
}

/** 確認アーム(タップ待受)を取り消す。 */
export async function DELETE() {
  cancelIdentify();
  return Response.json({ cancelled: true });
}
