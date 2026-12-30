// 두 번째 대답: 서버 함수.
// GenRank.com API 키는 이 함수의 비밀값으로만 존재하고, 화면이나 저장소에 나가지 않는다.
// GET ?q=<질문 slug>  최근 네 번의 주간 측정에서 나온 답을 이름 단위로 줄여서 돌려준다.
import { createClient } from "jsr:@supabase/supabase-js@2";

const API = "https://www.genrank.com/api/v2";
const WEEKS = 4;
const RETRY_MS = 60 * 60 * 1000;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Content-Type": "application/json; charset=utf-8",
};

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const send = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, ...extra } });

/** GenRank의 한 주는 한국 시각 일요일 0시에 시작한다. */
function currentWeek(now = Date.now()): string {
  const kst = new Date(now + 9 * 3600_000);
  kst.setUTCDate(kst.getUTCDate() - kst.getUTCDay());
  return kst.toISOString().slice(0, 10);
}
function shift(week: string, n: number): string {
  const d = new Date(week + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - 7 * n);
  return d.toISOString().slice(0, 10);
}

// deno-lint-ignore no-explicit-any
function reduce(r: any) {
  return {
    text: r.question.text,
    methodology: r.methodology_version,
    // deno-lint-ignore no-explicit-any
    models: Object.fromEntries(r.models.map((m: any) => [m.model_id, m.name])),
    // deno-lint-ignore no-explicit-any
    answers: r.responses.filter((x: any) => x.status === "ok").map((x: any) => ({
      m: x.model_id,
      at: x.measured_at,
      // deno-lint-ignore no-explicit-any
      n: x.entities.map((e: any) => [e.slug, e.name]),
      // deno-lint-ignore no-explicit-any
      c: x.citations.slice(0, 6).map((c: any) => [c.url, c.title ?? c.domain, c.domain]),
    })),
  };
}

async function fetchWeek(slug: string, week: string) {
  const key = (Deno.env.get("GENRANK_API_KEY") ?? "").trim();
  if (!key) throw new Error("NO_KEY");
  const r = await fetch(`${API}/questions/${encodeURIComponent(slug)}/results?language=ko&week=${week}`, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GENRANK_${r.status}`);
  const body = await r.json();
  if (body.week_start !== week || !body.responses?.length) return null;
  return reduce(body);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "GET") return send({ error: "GET 요청만 받습니다." }, 405);
  const slug = new URL(req.url).searchParams.get("q") ?? "";
  if (!/^[a-z0-9-]{3,120}$/.test(slug)) return send({ error: "질문 주소가 올바르지 않습니다." }, 400);

  const { data: q, error } = await db.from("sa_questions").select("*").eq("slug", slug).maybeSingle();
  if (error) return send({ error: "저장소를 읽지 못했습니다." }, 503);
  if (!q) return send({ error: "아직 다루지 않는 질문입니다." }, 404);

  const now = currentWeek();
  const { data: rows, error: failed } = await db.from("sa_weeks").select("week,payload").eq("slug", slug)
    .gte("week", shift(now, WEEKS)).order("week", { ascending: false });
  if (failed) return send({ error: "저장소를 읽지 못했습니다." }, 503, { "Retry-After": "60" });
  const have = new Map((rows ?? []).map((r) => [r.week as string, r.payload]));

  // 주가 시작되고 사흘 동안은 답이 덜 모인 주를 다시 받는다
  const young = Date.now() + 9 * 3600_000 - Date.parse(now + "T00:00:00Z") < 3 * 86400_000;
  // deno-lint-ignore no-explicit-any
  const partial = (p: any) => p.answers.length < Object.keys(p.models).length;
  let stale = false;
  const wanted = Array.from({ length: WEEKS }, (_, i) => shift(now, i)).filter((w) => !have.has(w) || (w === now && young && partial(have.get(w))));
  const cut = new Date(Date.now() - RETRY_MS).toISOString();
  // 조건을 건 갱신 한 번으로 차례를 잡아, 요청이 겹쳐도 한 시간에 한 번만 받아 온다
  const { data: mine } = wanted.length
    ? await db.from("sa_questions").update({ last_try: new Date().toISOString() }).eq("slug", slug).or(`last_try.is.null,last_try.lt.${cut}`).select("slug")
    : { data: [] };
  if (mine?.length) {
    for (const w of wanted) {
      try {
        const p = await fetchWeek(slug, w);
        if (p && p.answers.length >= (have.get(w)?.answers.length ?? 0)) {
          have.set(w, p);
          await db.from("sa_weeks").upsert({ slug, week: w, payload: p });
        }
      } catch (_e) {
        stale = true;
        break;
      }
    }
  }
  const weeks = [...have.keys()].sort().reverse().slice(0, WEEKS);
  if (!weeks.length) return send({ error: "GenRank.com에서 측정값을 받지 못했습니다." }, 503, { "Retry-After": "600" });
  return send(
    { slug, category: q.category, source: "GenRank.com", stale, weeks: weeks.map((w) => ({ week: w, ...have.get(w) })) },
    200,
    { "Cache-Control": "public, max-age=600" },
  );
});
