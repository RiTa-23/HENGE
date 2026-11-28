"use client";

import { constraintCharRejection, isApiError, type ThemeKind } from "@henge/shared";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/api/auth-client";
import { FingeringPicker } from "@/components/FingeringEditor";
import { LoginRequired } from "@/components/LoginRequired";
import { Shuriken } from "@/components/play/Shuriken";
import { encodeFingering, type Fingering, isDefaultFingering } from "@/lib/practice/fingering";
import { playHref } from "@/lib/ui/kind";

interface CreatedTheme {
  theme: { name: string };
  /** false なら既存テーマの再利用（生成は走っていない） */
  created: boolean;
  /** 本日の残ニューロン */
  neuronsRemaining?: number;
}

/** 利用者が作れる種別。ごちゃまぜは1つだけで、作る操作が無い */
type CreatableKind = Exclude<ThemeKind, "mix">;

/**
 * `kind` ごとに変わるのは**文言と入力の制限だけ**。作成の流れ（ログイン確認 →
 * 生成待ち → 結果）はテーマも最適化する音も同じなので、フォームを2組持たない。
 * DB上も同じテーブルで、APIも `kind` 1つで分岐している（docs/04-api.md）。
 */
const COPY = {
  theme: {
    label: "テーマ名（1〜30文字）",
    placeholder: "忍びの心得",
    maxLength: 30,
    submit: "作る",
    back: "テーマ作成に戻る",
    /** ひらがな以外も通るので、クライアント側での事前検査は無い */
    validate: (): string | null => null,
  },
  constraint: {
    label: "最適化する音（ひらがな1〜4文字）",
    placeholder: "ざ",
    maxLength: 4,
    submit: "この音で作る",
    back: "別の音を指定する",
    /**
     * **ひらがな以外・小書きのかなで始まる音はここで止める。** サーバーも
     * `VALIDATION_ERROR` で弾くが、送ってしまうと `GENERATION_RATE_LIMIT`（5回/60秒）を
     * 1つ消費するため、打ち間違いの数回で `RATE_LIMITED` に落ちる。判定規則そのものは
     * `packages/shared` の `constraintCharRejection` を共有していて、二重定義ではない
     */
    validate: (name: string): string | null => constraintCharRejection(name),
  },
} as const satisfies Record<CreatableKind, unknown>;

/**
 * テーマ／最適化する音の作成。生成を伴うので認証が要る。
 *
 * **ここは `<input>` を使ってよい。** IMEを避けるのは打鍵を拾うプレイ画面だけで、
 * テーマ名は日本語入力そのものが要る（不変条件7はタイピング判定の話）。
 */
export function CreateThemeForm({
  kind,
  initialName = "",
}: {
  kind: CreatableKind;
  /** プリセットから飛んできたときに埋めておく文字 */
  initialName?: string;
}) {
  const copy = COPY[kind];
  const { data: session, isPending } = authClient.useSession();
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * 失敗したときの本日の残ニューロン。**失敗でも消費は確定している**（不変条件11）ので、
   * AIを呼んだあとの失敗ならサーバーが返す。出さないと、残っているつもりで打ち直して
   * `QUOTA_EXCEEDED` に当たる
   */
  const [errorNeurons, setErrorNeurons] = useState<number | undefined>(undefined);
  const [created, setCreated] = useState<{
    name: string;
    created: boolean;
    neuronsRemaining?: number;
    /** 運指を決めて送ったか。既存と一致したときに「運指は変えていない」と添える */
    withFingering: boolean;
  } | null>(null);
  /**
   * 最適化の運指（作成時に決めると、その最適化の既定の運指になる）。
   * **どの音について決めたかも持つ。** 音を打ち直すと切り方（単位の数）が変わるので、
   * 別の音で決めた運指は使わない（標準運指から決め直し）
   */
  const [fingering, setFingering] = useState<{ sound: string; value: Fingering } | null>(null);

  /**
   * ブラウザバックで戻ってきたときに、生成中でもないのに手裏剣が回り続けるのを防ぐ。
   *
   * bfcache から復元されると React の state もそのまま戻るため、離脱時に
   * busy だった画面は「生成中」の見た目のまま固まる。復元時は必ず解除する。
   */
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(false);
    };
    globalThis.addEventListener("pageshow", onPageShow);
    return () => globalThis.removeEventListener("pageshow", onPageShow);
  }, []);

  if (isPending) return null;

  if (session === null) return <LoginRequired message="お題を作るにはログインが必要です。" />;

  const trimmed = name.trim();
  /** 運指を決められるのは、最適化で、音として受け付けられる入力のときだけ */
  const fingeringSound =
    kind === "constraint" && trimmed !== "" && copy.validate(trimmed) === null ? trimmed : null;
  const chosenFingering =
    fingering !== null && fingering.sound === fingeringSound ? fingering.value : null;

  const create = async (submitted: string, chosen: Fingering | null) => {
    const response = await fetch("/api/themes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind,
        name: submitted,
        ...(chosen === null ? {} : { fingering: encodeFingering(chosen) }),
      }),
    });
    const body: unknown = await response.json();

    if (!response.ok) {
      // 案内文はサーバーが組み立てたものをそのまま出す。QUOTA_EXCEEDED は
      // リセット時刻を含み、GENERATION_FAILED は名前の変更を促す
      //
      // **ここで「生成中」の再送はしない。** POST /api/themes は
      // GENERATION_IN_PROGRESS を返さない（ロックを取るのは
      // POST /prompts/regenerate だけ）。仮に再送すると、1回ごとに
      // GENERATION_RATE_LIMIT（5回/60秒）を消費して RATE_LIMITED に落ちる
      setError(isApiError(body) ? body.error.message : "お題を作れませんでした");
      setErrorNeurons((body as { neuronsRemaining?: number } | null)?.neuronsRemaining);
      setBusy(false);
      return;
    }

    // **既存と一致した場合もエラーにしない。** ただし**そのまま始めない。**
    // 作った直後に遊びたいとは限らず、続けて別のお題を作りたいこともある。
    // 勝手に始めると、その時点でお題を1組消費してしまう
    const { theme, created: isNew, neuronsRemaining } = body as CreatedTheme;
    setCreated({
      name: theme.name,
      created: isNew,
      neuronsRemaining,
      withFingering: chosen !== null,
    });
    setBusy(false);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const invalid = copy.validate(trimmed);
    if (invalid !== null) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    setErrorNeurons(undefined);
    void create(trimmed, chosenFingering);
  };

  if (created !== null) {
    return (
      <div className="mt-10 rounded-md border border-kin/60 bg-kinari/5 px-8 py-12 text-center">
        <p className="text-sm tracking-widest text-kinari/60">
          {created.created ? "お題ができました" : "同じお題が既にありました"}
        </p>
        <h2 className="mt-3 font-mincho text-2xl tracking-wide text-kinari">{created.name}</h2>
        {!created.created && (
          <p className="mt-4 text-sm text-kinari/50">
            作り直していないので、ニューロンは消費していません。
          </p>
        )}
        {/* 既存の運指は書き換えない（最初に作った人の運指のまま）。自分の運指は詳細ページで決められる */}
        {!created.created && created.withFingering && (
          <p className="mt-2 text-sm text-kinari/50">
            運指も既にある設定のままです。自分の運指は、詳細ページやプレイの開始前に決められます。
          </p>
        )}
        {created.neuronsRemaining !== undefined && (
          <p className="mt-4 text-sm text-kinari/50">
            本日の残りは
            {/* 小数のまま出しても読めないので切り捨てる。多く見せない側に倒す */}
            <span className="mx-1 font-mono text-kinari/80">
              {Math.floor(created.neuronsRemaining)}
            </span>
            ニューロンです。
          </p>
        )}

        <div className="mt-10 flex flex-wrap justify-center gap-4">
          <a
            href={playHref(kind, created.name)}
            className="rounded-md border border-shu bg-shu/15 px-8 py-3 tracking-widest text-kinari transition-colors hover:bg-shu/25"
          >
            プレイする
          </a>
          <button
            type="button"
            onClick={() => {
              setCreated(null);
              setName("");
              setFingering(null);
            }}
            className="rounded-md border border-kinari/20 px-8 py-3 tracking-widest text-kinari/80 transition-colors hover:border-kin hover:text-kinari"
          >
            {copy.back}
          </button>
        </div>
      </div>
    );
  }

  if (busy) {
    return (
      <div className="mt-10 flex flex-col items-center gap-6 rounded-md border border-kin/50 bg-kinari/5 px-8 py-14">
        <Shuriken size={72} />
        <p className="text-sm text-kinari/70">お題を作っています</p>
        <p className="text-sm text-kinari/40">＊ 十数秒かかります。閉じずにお待ちください。</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-10">
      <label htmlFor="theme-name" className="block text-sm tracking-widest text-kinari/60">
        {copy.label}
      </label>
      <input
        id="theme-name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={copy.maxLength}
        required
        placeholder={copy.placeholder}
        className="mt-3 w-full rounded-md border border-kinari/20 bg-kinari/5 px-4 py-3 text-kinari outline-none focus:border-kin"
      />

      {/*
        最適化の運指。**任意。** 決めると、この最適化を遊ぶ人の既定の運指になる
        （各自がその端末で決め直せる）。音が決まるまでは単位に切れないので出さない
      */}
      {fingeringSound !== null && (
        <details className="group mt-6">
          <summary className="w-fit cursor-pointer list-none rounded-full border border-kinari/15 px-4 py-1.5 text-xs tracking-widest text-kinari/60 transition-colors hover:border-kin hover:text-kinari">
            運指も決める（任意）
            <span className="ml-2 text-kinari/40">
              {chosenFingering === null ? "標準" : "最適化"}
            </span>
            <span className="ml-2 inline-block transition-transform group-open:rotate-180">▾</span>
          </summary>
          <p className="mt-4 text-sm leading-relaxed text-kinari/50">
            決めた運指は、この最適化を遊ぶ人の既定の運指になります。遊ぶ人はそれぞれ自分の運指に変えられます。
          </p>
          <div className="mt-5 rounded-lg border border-kinari/15 bg-kinari/5 p-6">
            <FingeringPicker
              sound={fingeringSound}
              value={chosenFingering}
              onChange={(next) =>
                // 標準運指と同じなら決めていない扱い（送っても保存されない）
                setFingering(
                  next === null || isDefaultFingering(fingeringSound, next)
                    ? null
                    : { sound: fingeringSound, value: next },
                )
              }
            />
          </div>
        </details>
      )}

      {error !== null && (
        <p className="mt-4 rounded-md border border-shu/50 bg-shu/10 px-4 py-3 text-sm text-kinari">
          {error}
          {errorNeurons !== undefined && (
            <span className="mt-2 block text-kinari/60">
              本日の残りは
              {/* 成功時と同じく切り捨てる。多く見せない側に倒す */}
              <span className="mx-1 font-mono text-kinari/80">{Math.floor(errorNeurons)}</span>
              ニューロンです。
            </span>
          )}
        </p>
      )}

      {/*
        **作成ボタンの手前に置く。** 規約は読まれないが、押す直前の一行は読まれる。
        利用者向けの削除導線は無く、退会しても残る（themes.created_by は ON DELETE SET NULL）
      */}
      <p className="mt-8 text-sm leading-relaxed text-kinari/50">
        作ったお題はすべての人に公開され、あとから消せません。アカウントを削除しても残ります（
        <a href="/terms" className="text-kin hover:text-kinari">
          利用規約
        </a>
        ）。
      </p>

      <button
        type="submit"
        disabled={name.trim() === ""}
        className="mt-4 rounded-md border border-shu bg-shu/15 px-10 py-3 tracking-[0.2em] text-kinari transition-colors hover:bg-shu/25 disabled:border-kinari/15 disabled:bg-transparent disabled:text-kinari/30"
      >
        {copy.submit}
      </button>
    </form>
  );
}
