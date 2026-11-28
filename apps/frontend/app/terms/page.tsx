import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ogFields, pageTitle } from "@/lib/og";

const TITLE = pageTitle("利用規約");
const DESCRIPTION = "HENGEを使うときの約束事。";

/** `SiteHeader` を置くので静的生成しない（app/privacy/page.tsx の説明を参照） */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  ...ogFields(TITLE, DESCRIPTION),
};

/**
 * 利用規約。**実装がそうなっているのに、どこにも書いていなかった前提**を書くための
 * ページ（Issue 130）。とくに「作ったテーマは公開され、自分では消せず、退会しても残る」。
 *
 * **実在しない手段を書かない。** ここに書いた手段は実装と一致していること。
 * - テーマ・お題を消せるのは運営だけ（`apps/backend/src/routes/admin.ts`）。利用者向けの
 *   削除導線は無い。`themes.created_by` は `ON DELETE SET NULL`
 * - 運指の投稿は投稿者本人と運営が消せる
 * - アカウントの削除と通報は、受け口が無いので X への連絡とする（プライバシーポリシーと同じ）
 * - 利用者のアカウントを止める仕組みは無いので、利用停止は書いていない
 *
 * 削除の導線や通報の受け口を作ったら、このページも同じPRで直す。
 * **課金・返金は書かない**（MVPのスコープ外。書くと将来の課金を匂わせる）。
 */

/** 見出しと本文の組（app/privacy/page.tsx と同じ形） */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="font-mincho text-xl tracking-wide text-kinari">{title}</h2>
      <div className="mt-4 space-y-4 leading-loose text-kinari/70">{children}</div>
    </section>
  );
}

/** 本文中で強調する語 */
function Em({ children }: { children: React.ReactNode }) {
  return <b className="font-normal text-kinari">{children}</b>;
}

export default function TermsPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl px-6 py-16">
        <h1 className="font-mincho text-3xl tracking-wide text-kinari">利用規約</h1>
        <p className="mt-5 leading-loose text-kinari/70">
          この規約は、HENGE（以下「本サービス」）を使うときの約束事です。
          本サービスを利用した時点で、この規約に同意したものとみなします。 個人情報の扱いは
          <a href="/privacy" className="text-kin hover:text-kinari">
            プライバシーポリシー
          </a>
          に定めています。
        </p>

        <Section title="本サービスについて">
          <ul className="list-disc space-y-2 pl-5">
            <li>本サービスは、個人が開発・運営する無料の日本語タイピング練習サービスです</li>
            <li>
              お題は、外部の無料枠（Cloudflare Workers AI）を使って作っています。
              枠を使い切った日は、その日のうちはお題を新しく作れません
            </li>
            <li>
              本サービスの内容は、予告なく変更・一時停止・終了することがあります。
              機能を「調整中」として止めることもあります
            </li>
          </ul>
        </Section>

        <Section title="作ったテーマは公開され、あとから消せません">
          <p>
            ログインすると、テーマ（最適化する音を含みます。以下同じ）を作れます。
            テーマを作る前に、次の点を確認してください。
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <Em>作ったテーマとそのお題は、すべての利用者に公開されます。</Em>
              一覧や、トップページの「よく打たれているお題」にも並びます
            </li>
            <li>
              <Em>作ったテーマは、作った人が自分で削除することはできません。</Em>
              削除できるのは運営だけです
            </li>
            <li>
              <Em>アカウントを削除しても、テーマとお題は残ります。</Em>
              作成者との結びつきだけが外れます
            </li>
          </ul>
          <p>テーマを作った時点で、これらに同意したものとみなします。</p>
        </Section>

        <Section title="お題はAIが作ります">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              お題は、入力されたテーマ名をもとにAIがその場で作ります。
              事実と異なる内容、不自然な日本語、テーマから外れた内容が含まれることがあります
            </li>
            <li>
              <Em>お題はタイピングの題材であって、情報として使うものではありません。</Em>
              内容が正しいことは保証しません。事実として扱ったり、判断の根拠にしたりしないでください
            </li>
            <li>
              本サービスは、生成されたお題を本サービスの中で公開・配信できるものとします。
              テーマを作った人を含め、利用者にお題に対する独占的な権利は生じません
            </li>
          </ul>
        </Section>

        <Section title="お題が集まらないことがあります">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              テーマによっては、何度作り直してもお題が十分に集まらないことがあります。
              その場合は「生成困難」の印を付けます。<Em>これは不具合ではなく、仕様の範囲です</Em>
            </li>
            <li>お題が尽きたテーマは、補充されるまで遊べないことがあります</li>
            <li>
              お題の生成には1人あたり1日の上限があります。
              生成に失敗した場合も、その生成で使った分は上限から差し引かれます
            </li>
          </ul>
        </Section>

        <Section title="ログインしない場合の記録">
          <p>
            ログインせずに遊んだ記録は、お使いのブラウザの中（localStorage）にだけ保存されます。
            <Em>ブラウザを変えたり、ブラウザのデータを消したりすると、記録は戻せません。</Em>
            本サービスの側にも記録は無いため、こちらから復元することもできません。
          </p>
        </Section>

        <Section title="アカウント">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              ログインはGoogleアカウントで行います。年齢などの利用条件は、Googleの定めに従います
            </li>
            <li>ユーザー名は、ランキングや運指の投稿とあわせて公開されます</li>
            <li>アカウントの削除を希望する場合は、下記の連絡先へお知らせください</li>
          </ul>
        </Section>

        <Section title="禁止事項">
          <p>次の行為を禁止します。</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              プログラムによる自動操作、短時間に大量のリクエストを送ることなど、
              本サービスに過度な負荷をかける行為。自動操作によってスコアを登録する行為
            </li>
            <li>1日の生成の上限を逃れるために、複数のアカウントを使う行為</li>
            <li>
              不適切なテーマ名・ユーザー名・説明文を入力する行為。他人を傷つける内容、
              差別的・性的・暴力的な内容、AIに不適切なお題を作らせることを狙った入力を含みます
            </li>
            <li>他人の権利（著作権、商標権、プライバシー、名誉など）を侵害する行為</li>
            <li>法令または公序良俗に反する行為</li>
            <li>他人や他の団体になりすます行為</li>
            <li>管理画面への不正なアクセス、またはその試み</li>
            <li>その他、本サービスの運営を妨げる行為</li>
          </ul>
          <p>
            お題の生成に使う外部の枠は、<Em>すべての利用者で分け合っています。</Em>
            誰かが1日の枠を使い切ると、その日は他の誰もお題を作れなくなります。
            1人あたりの上限はそれを防ぐためのものです。
          </p>
        </Section>

        <Section title="運営による削除">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              運営は、この規約に反するもの、または不適切と判断したテーマ・お題・運指の投稿を、
              予告なく削除できるものとします
            </li>
            <li>削除の理由は、個別にお知らせしないことがあります</li>
          </ul>
        </Section>

        <Section title="不適切なお題を見つけたら">
          <p>
            下記の連絡先へ、テーマ名と内容をお知らせください。
            読み仮名の誤りは、プレイの結果画面から報告できます。
          </p>
        </Section>

        <Section title="免責">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              本サービスは現状のまま提供します。正確さ、完全さ、役に立つこと、
              途切れずに使えることを保証しません
            </li>
            <li>
              本サービスを利用したこと、または利用できなかったことによって生じた損害について、
              運営者は、故意または重大な過失がある場合を除き、責任を負いません
            </li>
            <li>
              利用者どうし、または利用者と第三者との間で生じた問題は、当事者の間で解決してください
            </li>
          </ul>
        </Section>

        <Section title="規約の変更">
          <p>
            この規約は、必要に応じて変更することがあります。変更するときは、
            変更の内容と変更が効力を持つ日をこのページでお知らせします。
            その日以降に本サービスを利用した時点で、変更後の規約に同意したものとみなします。
          </p>
        </Section>

        <Section title="準拠法と裁判管轄">
          <p>
            この規約は日本法に従って解釈します。本サービスに関して紛争が生じた場合は、
            運営者の住所地を管轄する地方裁判所を、第一審の専属的合意管轄裁判所とします。
          </p>
        </Section>

        <Section title="連絡先">
          <p>
            本サービスは個人が開発・運営しています。お問い合わせは X（旧Twitter）へお願いします。
          </p>
          <p>
            <a
              href="https://x.com/ritaneco"
              className="text-kin hover:text-kinari"
              target="_blank"
              rel="noreferrer"
            >
              @ritaneco
            </a>
          </p>
        </Section>

        <p className="mt-12 text-sm text-kinari/50">制定日: 2026年11月28日</p>
      </main>
      <SiteFooter />
    </>
  );
}
