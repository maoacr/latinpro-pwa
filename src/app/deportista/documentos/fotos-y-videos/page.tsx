import type { Metadata } from "next";
import { Suspense } from "react";

import { saveImageUseAction } from "@/app/mi-cuenta/actions";
import { ImageUseAnswerForm } from "@/components/account/image-use";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { ImageUseCard } from "@/components/image-use/image-use-card";
import { IMAGE_TITLE } from "@/components/image-use/words";
import { loadImageUse } from "@/lib/image-use/data";
import { athleteSession } from "@/lib/plans/session";

export const metadata: Metadata = {
  title: IMAGE_TITLE,
  robots: { index: false },
};

async function Permission() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const use = await loadImageUse(session.supabase, session.userId);
  return (
    <>
      <ImageUseCard audience="athlete" use={use} />
      {use.document && use.answeredBy !== "academy" ? (
        <ImageUseAnswerForm
          answeredBy={use.answeredBy}
          guardian={use.guardian}
          document={use.document}
          isAnswered={use.answer !== "none"}
          saveAction={saveImageUseAction}
        />
      ) : null}
    </>
  );
}

/** Whether the academy may publish her photos and videos, and how to change it (ADR-0040). */
export default function AccountImageUsePage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Permission />
    </Suspense>
  );
}
