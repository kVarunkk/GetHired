# Applicant flows

## Applicant journey at a glance

```mermaid
flowchart LR
  SU["P2 Sign up"] --> A1["A1 Onboarding<br/>/get-started"]
  A1 --> A2["A2 Discover jobs<br/>/jobs"]
  A2 --> A3["A3 Job page tools<br/>/jobs/[id]"]
  A3 --> A4["A4 Apply / track"]
  A4 --> A8["A8 Screening interview<br/>(if company invites)"]
  A1 --> A5["A5 Resumes<br/>/resume"]
  A5 --> A6["A6 Resume review<br/>/resume-review"]
  A2 --> A7["A7 Practice interview<br/>/ai-interview"]
  A9["A9 Outreach inbox<br/>/opportunities"] --> A4
  A10["A10 Credits<br/>/dashboard/buy-credits"] -.-> A3 & A6 & A7
  A11["A11 Email crons"] -.-> A2
  A12["A12 Agent /agent"] -.-> A2 & A5 & A6 & A1 & A4
  A13["A13 Settings<br/>/settings"] -.-> A9 & A11
```

## A1. Onboarding

```mermaid
sequenceDiagram
  autonumber
  actor U as Applicant
  participant P as /get-started<br/>OnboardingComponent
  participant UR as uploadResumeFileAction
  participant PR as helpers/resume/parse-resume
  participant SO as submitOnboardingAction
  participant CO as helpers/user/complete-onboarding
  participant DB as resumes / user_info
  participant Q as onboarding_pipeline
  participant SCH as External scheduler
  participant W as GET /api/worker/user/onboarding
  participant G as Gemini
  participant RJ as processUserRelevance

  U->>P: upload PDF
  P->>UR: file
  UR->>DB: storage upload + insert resumes
  UR->>PR: parseResume (Gemini → resumes.content)
  Note over DB: trigger resumes_store_public_sections → resume_public_sections
  U->>P: preferences form
  P->>SO: values
  SO->>CO: zod (onboarding-profile = user_info allowlist)
  CO->>DB: update user_info, primary resume
  CO->>Q: send {userId, resumeId}
  CO->>CO: setUserAppMetadata(onboarding_complete)
  SCH->>W: X-Internal-Secret
  W->>Q: read
  opt resume not parsed
    W->>PR: parseResume
  end
  W->>G: updateUserEmbedding → user_info.embedding
  W->>RJ: fetch /api/jobs?sortBy=relevance → rerank → user_relevant_jobs
  W->>DB: user_info.relevant_jobs_update_status = done / failed
  W->>Q: delete
  P-->>U: useRelevantJobPoller polls status
```

### Onboarding with saved progress (behind `ONBOARDING_V2_ENABLED`, off)

The diagram above is the flow while the flag is off. With it on, `/get-started` is the three-step form (resume, details, preferences) in `OnboardingFlow`:

- **Drafts.** The form (`saveOnboardingDraftAction`) and the agent (`saveOnboardingProgress`) save to `applicant_onboarding` through `saveOnboardingDraft`. `loadOnboardingState` reads it back, and `onboardingProgress` says what's left.
- **Resume.** Step 1 can't be skipped. A picked file is only held until "Use this resume" uploads and reads it. Next refuses a resume that couldn't be read (`checkOnboardingResume`, also run by the completion helper; an onboarded user's other resume goes through `checkOnboardingResumeAction`). The location offered on step 3 is a listed city or country (`matchResumeLocation`).
- **Prefill.** `chooseOnboardingResumeAction` and uploads fill empty draft fields from the resume, marked as suggestions until confirmed. A user who isn't onboarded gets 2 free parses.
- **Finish.** `complete_applicant_onboarding` writes the profile, clears the draft and (once migration B is applied) grants the 5-credit bonus once. The phone number goes to `applicant_contacts`. The agent's `completeOnboarding` card also lists the saved draft values that finishing adds (`previewOnboardingCompletionAction`) and names skills the user didn't type or pick in the chat, which the agent may have suggested.
- **Checklist and reminder.** `getSetupChecklistAction` feeds the sidebar, `/agent` and dashboard checklist. `/updates/applicants/onboarding` sends at most 2 reminders; their link opens the public `/unsubscribe/onboarding/[token]` (one-click: `POST /api/onboarding-reminders/unsubscribe/[token]`).

### Updating the profile from a new resume (behind `PROFILE_UPDATE_OFFERS_ENABLED`, off)

When an onboarded applicant's main resume changes, they're asked whether to update the profile. Nothing changes without an answer.

```mermaid
flowchart LR
  CH["New main resume, or its file replaced"] --> PREP["prepareProfileUpdateOffer<br/>one Gemini reading per resume revision → profile_update_offers"]
  PREP --> LOAD["loadProfileUpdateOffer<br/>differences against the current profile"]
  LOAD --> PAGE["/resume dialog and notice"]
  LOAD --> AG["Agent: reviewProfileUpdates card"]
  LOAD --> MCP["MCP: get_profile_update_offer →<br/>apply_profile_updates (confirms)"]
  PAGE & AG & MCP --> APPLY["applyProfileUpdates<br/>chosen field names; values from the stored offer"]
  APPLY --> REF["refreshProfileAfterChange"]
```

- Compared: skills (only added, never removed), years of experience, name, LinkedIn, GitHub and phone. Job preferences are never offered.
- An offer shows only while its resume revision is still the main one. An applied or kept one isn't asked about again.
- An onboarded `/get-started` submit with another resume shows the differences on the details step, so saving is the answer.

## A2. Job discovery and search

```mermaid
flowchart TD
  J["/jobs, /remote-jobs/[location],<br/>/companies, /companies/[id]"] --> API["GET /api/jobs"]
  J --> F["GET /api/jobs/filters?query= → rpc search_job_companies<br/>GET /api/locations → view flat_locations"]
  J --> CF["GET /api/companies (+/filters)<br/>companiesFilterQueryBuilder → rpc match_all_companies,<br/>get_unique_*_company_info"]
  API --> SJ["helpers/jobs/search-jobs"]
  SJ --> FQB["filterQueryBuilder<br/>expandLocations → location_aliases"]
  FQB --> SORT{"sortBy"}
  SORT -- "date / filters" --> AJ[("all_jobs")]
  SORT -- "relevance (signed in)" --> URJ[("user_relevant_jobs inner join")]
  SORT -- "similar_jobs / standard vector" --> MV["rpc match_all_jobs_test(embedding)"]
  FQB --> MU["rpc get_masked_job_urls (service role)"]
  SJ --> RR["rerankJobsIfApplicable → POST /api/ai-search/jobs"]
  RR --> JEV{{"Rerank service"}}
  RR --> G{{"Gemini (reasons)"}}
  RR --> CR["rpc deduct_user_credits"]
  J --> BM["Create alert (banner, bell, empty state): createJobAlertAction → bookmarks<br/>≤ 5 active alerts → A11 job-alert; managed in /settings#job-alerts"]
  AG["agent / MCP: createJobAlert, listJobAlerts, updateJobAlert<br/>writes ask first (previewJobAlert)"] --> BM
```

## A3. Job page tools (`/jobs/[job_id]`)

```mermaid
flowchart LR
  JP["/jobs/[job_id]<br/>get-job-details → all_jobs<br/>closed (inactive) → ClosedJobView, noindex"] --> SUM["summarizeJobAction<br/>Gemini → credits"]
  JP --> Q["POST /api/ai-search/jobs/questions/[job_id]<br/>validateAndSanitize → Gemini → credits"]
  JP --> SIM["POST /api/ai-search/jobs/similar-jobs<br/>match_all_jobs_test + rerank"]
  JP --> FAV["favorite: POST /api/jobs/[id]/favorite<br/>or JobFavoriteBtn → setFavoriteAction →<br/>user_favorites, user_favorites_companies"]
  JP --> URL["GET /api/jobs/[id]/urls → get_masked_job_urls"]
  JP --> FB["submitJobFeedback → job_feedback"]
  JP --> RV["Review resume vs this JD → A6"]
  JP --> IV["Practice interview for this JD → A7"]
  JP --> AP["Apply → A4"]
```

## A4. Apply

```mermaid
sequenceDiagram
  autonumber
  actor U as Applicant
  participant JP as /jobs/[id] or /careers/[slug]/jobs/[id]
  participant AP as /jobs/[id]/apply or /careers/[slug]/jobs/[id]/apply
  participant SA as submitApplicationAction<br/>(helpers/applications/submit-application)
  participant DB as Postgres
  participant TR as applications triggers
  participant Q1 as application_screening_queue
  participant Q2 as company_notification_queue
  participant KW as /api/updates/knockouts/worker

  alt scraped job (all_jobs, external URL)
    U->>JP: Apply Now (JobApplyBtn) → opens the job's own site
    JP->>DB: deductApplicationCreditsAction → deduct_user_credits
    U->>JP: "Did you apply?" (JobStatusDialog)
    JP->>DB: trackExternalApplicationAction → applications insert (user client, job_post_id null)
    Note over JP,DB: later: setExternalApplicationStatusAction / removeExternalApplicationAction<br/>(JobPageDropdown, refused for platform jobs)
  else company job (job_postings): form, or the agent's Easy Apply (A12)
    U->>JP: Easy Apply (a link, no ?apply=true)
    JP->>AP: loadApplyPage: 404 (missing or closed job) / external job → job page / signed out → login returnTo (query kept) /<br/>company user → job page / not onboarded → /get-started / already applied → job page
    U->>AP: JobApplicationForm, one page: Resume + Questions (readApplicationForm / publicApplicationForm)<br/>source: careers_page from the careers route, job_board from ?src= on /jobs
    AP->>SA: resume + answers
    SA->>DB: resume belongs to user, job_postings (status active),<br/>job_posting_form_rules + duplicate check (service role)
    SA->>SA: validateAnswers + evaluateKnockouts
    SA->>DB: insert applications as the service role<br/>(answers, answers_v2, form_snapshot), users can't insert these themselves
    DB->>TR: protect_application_pipeline_columns, applications_sync_status (BEFORE)
    TR->>DB: first_pipeline_stage, log_application_applied → application_events
    TR->>Q1: enqueue_application_screening (+ application_screenings row) → C5
    TR->>Q2: notify_company_of_application → C11
    opt knockout reject rule
      SA->>DB: rejectForKnockout → stage Rejected + application_events
    end
    SA->>DB: application_knockouts (reject_email_due_at = +24h)
    SA->>DB: deduct_user_credits
    KW->>DB: due + still rejected → Resend email, reject_email_sent_at, email_sent event
  end
```

## A5. Resumes (`/resume`, `/resume/[id]`, `/resume/[id]/edit`)

The structured resume is the only copy: an upload is parsed while the user waits, and the file is never stored (RE-REQ-010/011). `resumes.content` holds the full resume (`version: 2`), and `resumes.contact` holds the name, email, phone and links, which never go in `content` (RE-REQ-004/005). `saveResume` (`helpers/resumes/update-resume.ts`) is the one write path for both (RE-REQ-033).

```mermaid
flowchart LR
  R["/resume"] --> UP["uploadResumeAction → parseResumeUpload (Gemini, in the request)<br/>→ saveResume: content + contact, schema_version 2"]
  R --> REUP["ResumeReuploadPrompt<br/>(a failed resume with no content)"]
  R --> PRIM["setPrimaryResumeAction → resumes.is_primary → updateUserEmbedding (Gemini) → user_info.embedding"]
  R --> API["GET/DELETE /api/resumes, /api/resumes/[id]"]
  R --> DET["/resume/[id]"]
  DET --> VIEW["ResumePreview from content + contact + template"]
  DET --> EDIT["/resume/[id]/edit → ResumeEditor → saveResume"]
  DET --> COPY["duplicateResume (RE-REQ-041)"]
  DET --> EXP["/api/resumes/[id]/export?format=pdf|docx<br/>(@react-pdf/renderer, docx)"]
  VIEW --> SNAP["resumes_store_public_sections → resume_public_sections<br/>(what companies may see, an allowlist)"]
  UP --> SNAP
  EDIT --> APP["an application copies resume_snapshot + resume_contact_snapshot"]
```

- **Version 1 resumes** still have `resume_path`. Every reader tolerates both shapes through `readResume`, a null `resume_path` and a null `contact` (RE-REQ-100). Opening the editor upgrades one in place (RE-REQ-095), and `GET /resume/[id]` still signs and shows the old PDF.
- **A resume with no content and no file** can't be edited, copied or exported. `/resume` and `/resume/[id]` ask for the file again (RE-REQ-098), over the same row, so its reviews and applications still point at it.
- **Review suggestions** are applied to a copy by default, or to the original; `resume_review_applied` keeps it idempotent and `resume_reviews.resume_revision` catches a stale page (RE-REQ-071…075).

## A6. Resume review

```mermaid
sequenceDiagram
  autonumber
  actor U as Applicant
  participant P as /resume-review
  participant SA as createResumeReview action /<br/>POST /api/resume-review
  participant H as start-review-analysis
  participant DB as resume_reviews / user_info
  participant G as Gemini flash-lite
  U->>P: resume + JD (or job from all_jobs)
  P->>SA: create
  SA->>DB: insert resume_reviews (status processing)
  SA->>H: startReviewAnalysis
  H-->>P: returns at once
  Note over H: after()
  H->>G: generateText (structured)
  H->>DB: update resume_reviews (analysis, done)
  H->>H: sendReviewStatusEmail
  H->>DB: deduct_user_credits (only on success)
  P->>DB: poll GET /api/resume-review/[id] → /resume-review/[reviewId]
  Note over P,DB: edits on the review page: updateReviewJdAction (job description),<br/>linkReviewResumeAction (pick one of the user's resumes),<br/>rename / delete → updateOwnedItemAction / deleteOwnedItemAction
```

## A7. Practice interview (voice)

```mermaid
sequenceDiagram
  autonumber
  actor U as Applicant
  participant P as /ai-interview → /interview/[id]
  participant CI as createInterviewAction
  participant H as useVoiceAgent (browser)
  participant ST as POST /api/interview/start
  participant DB as interviews / interview_sessions
  participant V as Voice server
  participant L as heartbeat / release actions
  participant FZ as finalizeInterviewSessionAction
  participant Q as interview_analysis_queue
  participant W as /api/updates/interview-analysis/worker (pg_cron 1m)
  participant G as Gemini

  U->>CI: JD / job
  CI->>DB: insert interviews (kind practice)
  U->>H: start
  H->>ST: interviewId
  ST->>DB: rpc reserve_interview_session (one live session)
  ST->>V: POST /sessions (x-backend-secret)
  ST->>DB: rpc activate_interview_session
  ST-->>H: wsUrl
  H->>V: WebSocket audio
  H->>DB: savePracticeTurnsAction → interview_sessions transcript
  loop every N s
    H->>L: rpc heartbeat_interview_session
  end
  H->>DB: deductInterviewSessionCreditsAction → rpc deduct_interview_session_credits
  H->>FZ: on end
  FZ->>DB: rpc finalize_interview_analysis_session → interview_analyses
  DB->>Q: send {analysisId}
  W->>Q: read
  W->>G: analyse transcript
  W->>DB: interview_analyses result
  W-->>U: email → /interview/[id]/analysis/[sessionId]
```

## A8. Screening interview (candidate side)

```mermaid
sequenceDiagram
  autonumber
  actor U as Candidate
  participant EM as Invite email (C10)
  participant P as /interview/screening/[id]
  participant SA as screening actions
  participant ST as POST /api/interview/screening/start
  participant DB as RPCs (security definer)
  participant V as Voice server
  participant CB as /api/internal/interview-transcript
  participant Q as interview_analysis_queue

  EM->>U: link
  U->>P: open
  P->>SA: getMyScreeningInterview → rpc my_screening_interviews
  U->>SA: recordScreeningConsent → rpc record_screening_consent
  opt
    U->>SA: requestScreeningAccommodation / declineScreeningInterview<br/>→ rpc + notify-company email
  end
  U->>ST: start
  ST->>DB: rpc reserve_screening_attempt
  ST->>DB: candidate-context (applications, resumes, user_info) + job description
  ST->>V: POST /sessions mode screening (must-ask questions)
  ST->>DB: rpc start_screening_attempt
  ST-->>P: wsUrl
  P->>V: WebSocket (browser saves nothing)
  V->>CB: transcript + x-voice-callback-secret
  CB->>DB: rpc finish_screening_session<br/>(interview_sessions, interviews, application_interviews,<br/>consume interview_minutes if ≥3 answers, else release hold)
  DB->>Q: interview_analyses + send
  Note over Q: worker screening branch → C10 report
```

## A9. Outreach inbox (`/opportunities`)

```mermaid
sequenceDiagram
  autonumber
  participant C as Company (C9)
  participant DB as candidate_outreach
  participant U as Candidate
  participant P as /opportunities, /opportunities/[id]
  participant SA as respondToOutreachAction
  participant RS as Resend
  C->>DB: rpc send_candidate_outreach + email to candidate
  U->>P: open (useOpenOutreachCount badge)
  P->>SA: interested / not interested / block
  SA->>DB: rpc respond_to_outreach → status, application_events,<br/>candidate_company_blocks
  SA->>RS: email the sending member (member-recipient)
  U->>DB: setOutreachPreferencesAction → user_info, candidate_company_blocks
  Note over DB: profile visits → candidate_profile_views<br/>(dashboard: rpc get_my_profile_view_count)
```

## A10. Credits and payments

```mermaid
flowchart TD
  BC["/dashboard/buy-credits"] --> CS["POST /api/dodo/create-checkout-session<br/>price_plan → payments (pending)"]
  CS --> DODO{{"Dodo checkout"}}
  DODO --> WH["POST /api/dodo/webhook<br/>billing_webhook_events (idempotent)"]
  WH --> FP["rpc fulfil_payment → user_info.ai_credits<br/>(company payments → grant_company_credits)"]
  WH --> EM["receipt email, payments.email_sent"]
  BC --> PAY["/payments/[id] → GET /api/dodo/download-invoice/[paymentId]"]
  REF["CreditDepositDialog → sendInviteEmail action<br/>(server: invitations row + email)"] --> GR["grantReferralCredits on invitee sign-up<br/>(pending invitation only)"]
  GR --> SH["markInviteDialogsShownAction<br/>(referrer sees 'invite accepted' once)"]
  SPEND["AI features"] --> DED["rpc deduct_user_credits<br/>(helpers/ai/deduct-user-credits)"]
  SPEND2["Voice practice"] --> DIS["rpc deduct_interview_session_credits"]
```

## A11. Applicant email crons (external scheduler)

```mermaid
flowchart LR
  SCH(("External scheduler")) --> E1["/updates/applicants/digest/enqueue"] --> Q1[["job_digest"]] --> W1["…/digest/worker<br/>relevant jobs + profile views → email"]
  SCH --> E2["/updates/applicants/relevant-jobs/enqueue"] --> Q2[["relevance_jobs"]] --> W2["…/relevant-jobs/worker<br/>processUserRelevance → user_relevant_jobs"]
  SCH --> E3["/updates/applicants/recharge/enqueue<br/>ai_credits low"] --> Q3[["recharge_jobs"]] --> W3["…/recharge/worker → recharge email"]
  SCH --> D1["/updates/applicants/applications<br/>7-day status reminder"]
  SCH --> D2["/updates/applicants/favorites<br/>favourited, not applied"]
  SCH --> D3["/updates/applicants/job-alert (daily)<br/>active bookmarks; weekly alerts on Mondays; one email per alert"]
  SCH --> D4["/updates/applicants/onboarding<br/>unfinished, under 14 days old; at most 2 reminders"]
  RJA["relevantJobsUpdateAction (manual refresh)"] --> Q2
```

## A12. Agent (applicant role)

```mermaid
sequenceDiagram
  autonumber
  actor U as Applicant
  participant CP as /agent ChatPane (useChat)
  participant R as POST /api/agent/chat
  participant AU as requireAgentUser
  participant DB as agent_sessions / agent_messages / agent_memories
  participant M as streamText (Gemini)
  participant T as createAgentTools(ctx)
  participant AP as toolApproval policy

  U->>CP: message
  CP->>R: UIMessage (+ approvals)
  R->>AU: role from app_metadata
  R->>DB: upsert session, mergeClientUpdates, last 20 msgs + summary + memories
  R->>M: system prompt + tools (abortSignal)
  loop until stop / AGENT_MAX_STEPS
    M->>T: tool call
    T->>AP: needs approval?
    alt asks
      AP-->>CP: approval-requested (Approve / Deny)
    else runs
      T->>T: run the tool (see table below)
    end
  end
  R->>R: generateFollowUps → data-suggestions
  R->>DB: persist messages (seq), summarise long chats
  R->>R: PostHog agent_chat_turn, flushAgentTraces (Arize)
  CP->>R: GET/PATCH/DELETE /api/agent/sessions*, /api/agent/memories*
```

Applicant tools (`helpers/agent/tools/`). The ones marked **asks** show an Approve / Deny card first (`helpers/agent/approval.ts`).

| Group | Tools |
|---|---|
| Profile + onboarding | `getMyProfile`, `updateMyPreferences` (**asks**), `getOnboardingStatus`, `saveOnboardingProgress` (the draft only; asks after text other people wrote), `completeOnboarding` (**asks**), `reviewProfileUpdates` (client card; the click applies) |
| Jobs | `searchJobs`, `naturalLanguageJobSearch`, `findRelevantJobs`, `findSimilarJobs`, `getJobDetails`, `saveJob`, `unsaveJob`, `listSavedJobs` |
| Applications | `listApplications`, `updateApplicationStatus` (external jobs only), `getApplicationForm`, `submitApplication`: Easy Apply through the same `submitApplication` helper as the form (A4), 1 credit (**asks**, card from `previewAgentApplicationAction`) |
| Resumes | `listResumes`, `setPrimaryResume`, `requestResumeUpload`, `pickResumeForJob` (`helpers/resume-review/rank-resumes-for-job`, `shortlist-resumes`), `startResumeReview` (**asks**), `getResumeReview` |
| Interviews | `listInterviews`, `listScreeningInterviews`, `getInterviewAnalysis`, `createInterview` |
| Memory | `saveMemory`, `deleteMemory` |

## A13. Settings (`/settings`)

```mermaid
flowchart LR
  S["/settings"] --> EP["EmailPreferences → setEmailPreferenceAction<br/>(one subscription flag on user_info)"]
  S --> PS["PrivacySettings"]
  PS --> PV["ProfileVisibilitySetting →<br/>setProfileVisibilityAction (user_info.is_public)"]
  PS --> OP["OutreachPreferences → setOutreachPreferencesAction,<br/>unblockCompanyAction → user_info, candidate_company_blocks (A9)"]
  NAV["Navbar FeedbackForm"] --> FB["submitFeedbackAction → feedbacks"]
```
