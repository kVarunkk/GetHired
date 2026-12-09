import { reportError } from "@/helpers/posthog/report-error";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { embedProfileText, profileEmbeddingText, PROFILE_EMBEDDING_COLUMNS } from "@/helpers/embeddings/profile-text";

export async function updateUserEmbedding(userId: string) {
  try {
    const supabase = createServiceRoleClient();
    const result = await Promise.all([
      supabase
        .from("resumes")
        .select("content")
        .eq("user_id", userId)
        .eq("is_primary", true)
        .maybeSingle(),
      supabase
        .from("user_info")
        .select(PROFILE_EMBEDDING_COLUMNS)
        .eq("user_id", userId)
        .single(),
    ]);

    const [resume, profile] = result;

    const { data: resumeData, error: resumeError } = resume;
    const { data: userData, error: profileError } = profile;

    if (resumeError || profileError) {
      throw new Error(
        "Some error occured." +
          resumeError?.message +
          "---------" +
          profileError?.message,
      );
    }

    const embedding = await embedProfileText(profileEmbeddingText(userData, resumeData?.content));

    // 4. Update Supabase
    const { error: updateError } = await supabase
      .from("user_info")
      .update({
        embedding_new: embedding as unknown as string,
        embedding_updated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userData.user_id);

    if (updateError) {
      reportError("Supabase update error:", updateError);
      throw new Error("Failed to update user embedding");
    }

    return { success: true };
  } catch (error) {
    reportError(error instanceof Error ? error.message : String(error));
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Unknown error occured while updating user embedding",
    };
  }
}
