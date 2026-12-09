import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useIsFocused } from "expo-router/react-navigation";
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/BottomSheet';
import {
    EmptyProfilePanel,
    MetricStrip,
    ProfileCompletionCard,
    ProfileHero,
    ProfileHistoryCard,
    ProfileLoadingSkeleton,
    ProfilePillRow,
    ProfileSection,
    ProfileSegmentedControl,
    ProfileTopBar,
    ReviewCard,
    VerificationStatusPanel,
    type MetricItem,
    type ProfileMode,
} from '@/components/profile/ProfilePrimitives';
import { color, space, typography } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { useSafeTopInset } from '@/hooks/use-safe-top-inset';
import { listClientHiringHistory } from '@/services/client-profile.service';
import { listMyCredentials } from '@/services/credential.service';
import { listMyJobs } from '@/services/job.service';
import {
    formatJobPostTitle,
    formatServicePostTitle,
    isPresenceActive,
} from '@/services/marketplace.helpers';
import { getProfileCompletionDestination } from '@/services/profile-completion-actions';
import { getMyProfileCompletion } from '@/services/profile-completion.service';
import { listClientReviews, listWorkerReviews } from '@/services/review.service';
import { normalizeSkillList } from '@/services/service-classification';
import { listMyServices } from '@/services/service-profile.service';
import { listWorkerHistory } from '@/services/worker-profile.service';
import type {
    CredentialSummary,
    JobSummary,
    ProviderService,
    PublicProfileHistoryItem,
    PublicProfileReview,
} from '@/types/marketplace.types';
import type {
    ProfileCompletionAction,
    ProfileCompletionMode,
    ProfileCompletionStatus,
} from '@/types/profile.types';
import type { UserPreferences } from '@/types/onboarding.types';
import { showAlert } from '@/utils/alert';

export default function ProfileScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const topInset = useSafeTopInset();
  const [mode, setMode] = useState<ProfileMode>('work');
  const { profile, loading: profileLoading, preferences, version } = useProfile();
  const [completion, setCompletion] = useState<ProfileCompletionStatus | null>(null);
  const listingSkills = normalizeSkillList({
    skills: completion?.work.offeredServices ?? [],
    customSkills: completion?.work.customOfferedServices ?? [],
  });
  const [dataLoading, setDataLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [services, setServices] = useState<ProviderService[]>([]);
  const [workHistory, setWorkHistory] = useState<PublicProfileHistoryItem[]>([]);
  const [hiringHistory, setHiringHistory] = useState<PublicProfileHistoryItem[]>([]);
  const [credentials, setCredentials] = useState<CredentialSummary[]>([]);
  const [workerReviews, setWorkerReviews] = useState<PublicProfileReview[]>([]);
  const [clientReviews, setClientReviews] = useState<PublicProfileReview[]>([]);
  const [quickActionsVisible, setQuickActionsVisible] = useState(false);
  const [listingSkillSheetVisible, setListingSkillSheetVisible] = useState(false);
  const hasLoadedProfileDataRef = useRef(false);

  useEffect(() => {
    if (profileLoading || !isFocused) return undefined;

    let active = true;
    // Only the first load blocks the screen. `dataLoading` starts out true and
    // only turns false once that load succeeds, so it never needs raising here.
    const showBlockingLoader = !hasLoadedProfileDataRef.current;

    // A focus refresh clears the previous error as it starts. Deriving that
    // instead would need a per-focus request key on top of the ref above.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadError(null);

    Promise.all([
      getMyProfileCompletion(),
      listMyJobs(),
      listMyServices(),
      listMyCredentials(),
      profile?.id ? listWorkerReviews(profile.id) : Promise.resolve({ data: [], error: null } as const),
      profile?.id ? listClientReviews(profile.id) : Promise.resolve({ data: [], error: null } as const),
      profile?.id ? listWorkerHistory(profile.id) : Promise.resolve({ data: [], error: null } as const),
      profile?.id ? listClientHiringHistory(profile.id) : Promise.resolve({ data: [], error: null } as const),
    ])
      .then(([
        completionResult,
        jobResult,
        serviceResult,
        credentialResult,
        workerReviewResult,
        clientReviewResult,
        workHistoryResult,
        hiringHistoryResult,
      ]) => {
        if (!active) return;

        if (completionResult.error || !completionResult.data) {
          setCompletion(null);
          setLoadError(completionResult.error ?? 'Could not load your profile details.');
        } else {
          setCompletion(completionResult.data);
        }

        setJobs(jobResult.error || !jobResult.data ? [] : jobResult.data);
        setServices(serviceResult.error || !serviceResult.data ? [] : serviceResult.data);
        setCredentials(credentialResult.error || !credentialResult.data ? [] : credentialResult.data);
        setWorkerReviews(workerReviewResult.error || !workerReviewResult.data ? [] : [...workerReviewResult.data]);
        setClientReviews(clientReviewResult.error || !clientReviewResult.data ? [] : [...clientReviewResult.data]);
        setWorkHistory(workHistoryResult.error || !workHistoryResult.data ? [] : [...workHistoryResult.data]);
        setHiringHistory(hiringHistoryResult.error || !hiringHistoryResult.data ? [] : [...hiringHistoryResult.data]);
      })
      .catch(() => {
        if (active) {
          setLoadError('Could not refresh your profile right now.');
        }
      })
      .finally(() => {
        if (active) {
          hasLoadedProfileDataRef.current = true;
          if (showBlockingLoader) {
            setDataLoading(false);
          }
        }
      });

    return () => {
      active = false;
    };
  }, [isFocused, profile?.id, profileLoading, version]);

  const displayName =
    profile?.full_name ||
    `${profile?.first_name ?? ''} ${profile?.last_name ?? ''}`.trim() ||
    'Konektado resident';
  const publicLocation = [profile?.barangay, profile?.city].filter(Boolean).join(', ') || 'Location not set';
  const isVerified = Boolean(completion?.isVerified || profile?.barangay_verified_at || profile?.verified_at);
  const activeCompletion = mode === 'work' ? completion?.workCompletion : completion?.hiringCompletion;
  const heroCompletion = completion && !completion.coreComplete ? completion.coreCompletion : activeCompletion;
  const modeAvailability = mode === 'work' ? completion?.work.availability : completion?.hiring.preferredSchedule;
  const metrics = mode === 'work'
    ? getWorkMetrics({ completion, reviews: workerReviews, services })
    : getHiringMetrics({ jobs, reviews: clientReviews });
  const isLoading = profileLoading || dataLoading;

  const openCompletion = (nextMode: ProfileCompletionMode) => {
    router.push({
      pathname: '/profile/complete' as never,
      params: { mode: nextMode },
    });
  };

  const openProfileAction = (action: ProfileCompletionAction) => {
    const destination = getProfileCompletionDestination(action);

    if (destination.type === 'message') {
      showAlert(destination.title, destination.message);
      return;
    }

    router.push({
      pathname: destination.pathname as never,
      params: destination.params,
    });
  };

  return (
    <View style={styles.screen}>
      <ProfileTopBar onSettings={() => router.push('/profile/settings')} topInset={topInset} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, space.sm) + 96 }]}
        showsVerticalScrollIndicator={false}>
        {isLoading ? (
          <ProfileLoadingSkeleton />
        ) : (
          <>
            <ProfileSegmentedControl mode={mode} onChange={setMode} />

            {loadError ? (
              <View style={styles.errorBand}>
                <MaterialIcons color={color.warning} name="warning-amber" size={18} />
                <Text style={styles.errorText}>{loadError}</Text>
              </View>
            ) : null}

            <ProfileHero
              avatarUrl={completion?.core.avatarUrl ?? profile?.avatar_url}
              badgeIcon={getVerificationBadgeIcon(completion)}
              badgeLabel={completion?.verification.label ?? (isVerified ? 'Verified' : 'Verification needed')}
              badgeTone={isVerified ? 'success' : 'warning'}
              initials={getInitials(displayName)}
              location={publicLocation}
              name={displayName}
              onAddPhoto={() =>
                openProfileAction({
                  id: 'profile-photo',
                  kind: 'add_profile_photo',
                  label: 'Add profile photo',
                  mode: 'core',
                  optional: true,
                })
              }
              onEdit={() => setQuickActionsVisible(true)}
              photoRecommended={Boolean(completion?.photoRecommended ?? !profile?.avatar_url)}
              presenceActive={isPresenceActive(modeAvailability)}
              stepsLabel={getModeStepsLabel(heroCompletion)}>
              <MetricStrip items={metrics} />
            </ProfileHero>

            {mode === 'work' ? (
              <WorkProfileContent
                completion={completion}
                credentials={credentials}
                history={workHistory}
                onAction={openProfileAction}
                reviews={workerReviews}
                services={services}
                onAddCredential={() =>
                  openProfileAction({
                    id: 'credentials',
                    kind: 'add_credential',
                    label: 'Add credential',
                    mode: 'work',
                    optional: true,
                  })
                }
                onCreateListingForSkill={() => setListingSkillSheetVisible(true)}
                onManageServices={() => router.push('/post/active')}
                onOpenService={(serviceId) =>
                  router.push({ pathname: '/services/[serviceId]', params: { serviceId } })
                }
              />
            ) : (
              <HiringProfileContent
                completion={completion}
                history={hiringHistory}
                jobs={jobs}
                onAction={openProfileAction}
                reviews={clientReviews}
                onCompleteHiring={() => openCompletion('hiring')}
                onManagePosts={() => router.push('/post/active')}
                onOpenJob={(jobId) => router.push({ pathname: '/job/[jobId]', params: { jobId } })}
              />
            )}

            <PrivateToolsSection
              discoveryMeta={getDiscoveryPreferenceFooter(preferences)}
              onOpenDiscoveryPreferences={() => router.push('/profile/discovery-preferences' as never)}
              onOpenSavedPosts={() => router.push('/saved' as never)}
            />
          </>
        )}
      </ScrollView>
      <ProfileQuickActionsSheet
        mode={mode}
        onClose={() => setQuickActionsVisible(false)}
        onSettings={() => {
          setQuickActionsVisible(false);
          router.push('/profile/settings');
        }}
        onUpdatePhoto={() => {
          setQuickActionsVisible(false);
          openProfileAction({
            id: 'profile-photo',
            kind: 'add_profile_photo',
            label: 'Update profile picture',
            mode: 'core',
            optional: true,
          });
        }}
        onViewPublicProfile={() => {
          setQuickActionsVisible(false);
          if (!profile?.id) {
            showAlert('Public profile', 'Sign in again to preview your public profile.');
            return;
          }

          if (mode === 'work') {
            router.push({ pathname: '/worker/[workerId]' as never, params: { workerId: profile.id } });
            return;
          }

          router.push({ pathname: '/client/[clientId]' as never, params: { clientId: profile.id } });
        }}
        visible={quickActionsVisible}
      />

      {/*
        Path B into Create Service. Both this and Post -> Offer a service open
        the same listing editor; this one simply carries the chosen skill so
        the resident is not asked to classify the listing again.
      */}
      <BottomSheet
        onClose={() => setListingSkillSheetVisible(false)}
        visible={listingSkillSheetVisible}>
        <View style={styles.listingSkillSheet}>
          <Text style={styles.listingSkillTitle}>Which skill are you offering?</Text>
          <Text style={styles.listingSkillDescription}>
            This starts a new service listing. You can still change it before posting.
          </Text>
          <View style={styles.listingSkillRow}>
            {[...listingSkills.skills, ...listingSkills.customSkills].map((skill) => (
              <Pressable
                accessibilityRole="button"
                key={skill}
                onPress={() => {
                  setListingSkillSheetVisible(false);
                  router.push({ pathname: '/create-service', params: { skill } });
                }}
                style={({ pressed }) => [styles.listingSkillChip, pressed && styles.pressed]}>
                <Text style={styles.listingSkillChipText}>{skill}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setListingSkillSheetVisible(false);
              router.push('/create-service');
            }}
            style={({ pressed }) => [styles.listingSkillSecondary, pressed && styles.pressed]}>
            <Text style={styles.listingSkillSecondaryText}>Something else</Text>
          </Pressable>
        </View>
      </BottomSheet>
    </View>
  );
}

function PrivateToolsSection({
  discoveryMeta,
  onOpenDiscoveryPreferences,
  onOpenSavedPosts,
}: {
  discoveryMeta: string;
  onOpenDiscoveryPreferences: () => void;
  onOpenSavedPosts: () => void;
}) {
  return (
    <ProfileSection title="Private tools">
      <View style={styles.privateToolList}>
        <PrivateToolRow
          actionLabel="View"
          icon="bookmark"
          meta="Only you can see these."
          onPress={onOpenSavedPosts}
          subtitle="Jobs and services you bookmarked."
          title="Saved posts"
        />
        <View style={styles.privateToolDivider} />
        <PrivateToolRow
          actionLabel="Edit"
          icon="tune"
          meta={discoveryMeta}
          onPress={onOpenDiscoveryPreferences}
          subtitle="Choose what Home and Search recommend first."
          title="Discovery preferences"
        />
      </View>
    </ProfileSection>
  );
}

function PrivateToolRow({
  actionLabel,
  icon,
  meta,
  onPress,
  subtitle,
  title,
}: {
  actionLabel: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  meta: string;
  onPress: () => void;
  subtitle: string;
  title: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.privateToolRow, pressed && styles.pressed]}>
      <View style={styles.privateToolIcon}>
        <MaterialIcons color={color.verificationBlue} name={icon} size={21} />
      </View>
      <View style={styles.privateToolCopy}>
        <View style={styles.privateToolTitleRow}>
          <Text numberOfLines={1} style={styles.privateToolTitle}>
            {title}
          </Text>
          <Text style={styles.privateToolAction}>{actionLabel}</Text>
        </View>
        <Text style={styles.privateToolSubtitle}>{subtitle}</Text>
        <View style={styles.privateToolMetaRow}>
          <MaterialIcons color={color.textSubtle} name="lock-outline" size={14} />
          <Text numberOfLines={1} style={styles.privateToolMeta}>
            {meta}
          </Text>
        </View>
      </View>
      <MaterialIcons color={color.textSubtle} name="chevron-right" size={22} />
    </Pressable>
  );
}

function ProfileQuickActionsSheet({
  mode,
  onClose,
  onSettings,
  onUpdatePhoto,
  onViewPublicProfile,
  visible,
}: {
  mode: ProfileMode;
  onClose: () => void;
  onSettings: () => void;
  onUpdatePhoto: () => void;
  onViewPublicProfile: () => void;
  visible: boolean;
}) {
  return (
    <BottomSheet maxHeight="46%" onClose={onClose} visible={visible}>
      <View style={styles.quickSheetHeader}>
        <Text style={styles.quickSheetTitle}>Profile actions</Text>
        <Text style={styles.quickSheetSubtitle}>Update how neighbors see your public profile.</Text>
      </View>
      <View style={styles.quickActionList}>
        <QuickActionRow
          icon="photo-camera"
          label="Update profile picture"
          subtitle="Use a clear public photo"
          onPress={onUpdatePhoto}
        />
        <QuickActionRow
          icon="visibility"
          label="View public profile"
          subtitle={mode === 'work' ? 'Preview your public worker profile' : 'Preview your public hiring profile'}
          onPress={onViewPublicProfile}
        />
        <QuickActionRow
          icon="settings"
          label="Settings"
          subtitle="Account, setup, credentials, and logout"
          onPress={onSettings}
        />
      </View>
    </BottomSheet>
  );
}

function QuickActionRow({
  icon,
  label,
  onPress,
  subtitle,
}: {
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  onPress: () => void;
  subtitle: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.quickActionRow, pressed && styles.pressed]}>
      <View style={styles.quickActionIcon}>
        <MaterialIcons color={color.verificationBlue} name={icon} size={21} />
      </View>
      <View style={styles.quickActionCopy}>
        <Text style={styles.quickActionLabel}>{label}</Text>
        <Text style={styles.quickActionSubtitle}>{subtitle}</Text>
      </View>
      <MaterialIcons color={color.textSubtle} name="chevron-right" size={22} />
    </Pressable>
  );
}

function WorkProfileContent({
  completion,
  credentials,
  history,
  onAction,
  onAddCredential,
  onCreateListingForSkill,
  onManageServices,
  onOpenService,
  reviews,
  services,
}: {
  completion: ProfileCompletionStatus | null;
  credentials: CredentialSummary[];
  history: PublicProfileHistoryItem[];
  onAction: (action: ProfileCompletionAction) => void;
  onAddCredential: () => void;
  onCreateListingForSkill: () => void;
  onManageServices: () => void;
  onOpenService: (serviceId: string) => void;
  reviews: PublicProfileReview[];
  services: ProviderService[];
}) {
  const skillLabels = uniqueList([
    ...(completion?.work.offeredServices ?? []),
    ...(completion?.work.customOfferedServices ?? []),
  ]);
  const work = completion?.work;
  const activeServices = services.filter((service) => service.isActive);

  return (
    <>
      <ProfileSection title="Complete profile">
        {shouldShowVerificationPanel(completion) ? (
          <VerificationStatusPanel status={completion.verification} onAction={onAction} />
        ) : null}
        {completion && !completion.coreComplete ? (
          <ProfileCompletionCard completion={completion.coreCompletion} mode="core" onAction={onAction} />
        ) : completion?.workCompletion ? (
          <ProfileCompletionCard completion={completion.workCompletion} mode="work" onAction={onAction} />
        ) : null}
      </ProfileSection>

      <ProfileSection title="About My Work">
        {work?.headline || work?.bio ? (
          <ProfileHistoryCard
            description={work.bio || 'Add a short work bio so clients know how you generally work.'}
            footerLeft="Work Profile"
            footerRight={work.headline ? 'Summary set' : 'Intro set'}
            meta="Work Profile"
            title={work.headline || 'About my work'}
          />
        ) : (
          <EmptyProfilePanel
            icon="badge"
            message="Add a flexible work summary. Pricing and service-specific requirements belong in Service Listings."
            title="No work summary yet"
          />
        )}
      </ProfileSection>

      {/*
        Skills describe what the resident can do. Listings are what they are
        actively offering, and they are created and managed in Post (DEC-093).
        The pills stay read-only and the listing action is labelled outright,
        so tapping a skill can never be mistaken for posting a service.
      */}
      <ProfileSection title="Skills">
        {skillLabels.length ? (
          <>
            <ProfilePillRow values={skillLabels} />
            <Text style={styles.sectionNote}>
              Skills are provided by the resident. They say what you can do, not what you are
              offering right now.
            </Text>
            <Pressable
              accessibilityLabel="Create a listing from one of your skills"
              accessibilityRole="button"
              onPress={onCreateListingForSkill}
              style={({ pressed }) => [styles.sectionAction, pressed && styles.pressed]}>
              <MaterialIcons color={color.primary} name="add" size={18} />
              <Text style={styles.sectionActionText}>Create a listing from a skill</Text>
            </Pressable>
          </>
        ) : (
          <EmptyProfilePanel
            icon="handyman"
            message="Add the things you know how to do. Skills are separate from active service listings."
            title="No skills yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Experience">
        <ProfileHistoryCard
          description="Experience grows through completed work, credentials, and worker reviews."
          footerLeft={`${history.length} completed ${history.length === 1 ? 'work item' : 'work items'}`}
          footerRight={`${reviews.length} ${reviews.length === 1 ? 'review' : 'reviews'}`}
          meta="Trust summary"
          title="Work experience"
        />
      </ProfileSection>

      <ProfileSection title="Credentials" onAdd={onAddCredential}>
        {credentials.length ? (
          credentials.slice(0, 3).map((credential) => (
            <ProfileHistoryCard
              description={credential.issuer ? `Issued by ${credential.issuer}` : 'Optional trust proof'}
              footerRight={formatCredentialStatus(credential.status)}
              key={credential.id}
              meta="Trust booster"
              rightLabel={formatShortDate(credential.createdAt)}
              title={credential.title}
            />
          ))
        ) : (
          <EmptyProfilePanel
            icon="workspace-premium"
            message="Optional: add certificates or proof of training to build more trust."
            title="No credentials yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Usual Availability">
        {work?.availability ? (
          <ProfileHistoryCard
            description={work.availability}
            footerLeft="Profile default"
            footerRight="Can vary by listing"
            meta="Used only as a starting point for new listings"
            title="Usual availability"
          />
        ) : (
          <EmptyProfilePanel
            icon="schedule"
            message="Add when you are usually available. Each Service Listing can still set its own availability."
            title="No usual availability yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Usual Service Area">
        {work?.serviceArea ? (
          <ProfileHistoryCard
            description={work.serviceArea}
            footerLeft="Profile default"
            footerRight="Can vary by listing"
            meta="Used only as a starting point for new listings"
            title="Usual service area"
          />
        ) : (
          <EmptyProfilePanel
            icon="location-on"
            message="Add the area where you usually work. Each Service Listing can still use its own service area."
            title="No usual service area yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Worker Reviews">
        {reviews.length ? (
          reviews.slice(0, 3).map((review) => (
            <ReviewCard
              body={review.comment || 'No written feedback.'}
              key={review.id}
              rating={review.rating.toFixed(1)}
              title="Client feedback"
            />
          ))
        ) : (
          <EmptyProfilePanel
            icon="rate-review"
            message="Reviews appear after completed work."
            title="No worker reviews yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Work History">
        {history.length ? (
          history.slice(0, 4).map((item) => (
            <ProfileHistoryCard
              description={item.serviceLabel || item.category || 'Completed marketplace work'}
              footerLeft={item.locationText || 'Barangay area'}
              footerRight="Completed"
              key={item.id}
              meta="Completed work"
              rightLabel={formatShortDate(item.completedAt)}
              title={item.title}
            />
          ))
        ) : (
          <EmptyProfilePanel
            icon="work-history"
            message="Completed work will appear here after marketplace jobs are finished."
            title="No work history yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Services Offered">
        {activeServices.length ? (
          <>
            {activeServices.slice(0, 3).map((service) => (
              <ProfileHistoryCard
                description={service.description || service.availabilityText}
                footerLeft={service.locationText ?? service.barangay ?? 'Location to coordinate'}
                footerRight="Active"
                key={service.id}
                meta="Active service listing"
                onPress={() => onOpenService(service.id)}
                rightLabel={formatShortDate(service.createdAt)}
                title={formatServicePostTitle({
                  title: service.title,
                  category: service.category,
                })}
              />
            ))}
            <ProfileHistoryCard
              description="Open Post Dashboard when you need to manage service listings."
              footerLeft="Post Dashboard"
              footerRight="Service listings"
              meta="Post Dashboard"
              onPress={onManageServices}
              title="Open Post Dashboard"
            />
          </>
        ) : (
          <EmptyProfilePanel
            icon="work-history"
            message="Active service listings will appear here. Open Post Dashboard for listing management."
            title="No active services offered"
          />
        )}
      </ProfileSection>
    </>
  );
}

function HiringProfileContent({
  completion,
  history,
  jobs,
  onAction,
  onCompleteHiring,
  onManagePosts,
  onOpenJob,
  reviews,
}: {
  completion: ProfileCompletionStatus | null;
  history: PublicProfileHistoryItem[];
  jobs: JobSummary[];
  onAction: (action: ProfileCompletionAction) => void;
  onCompleteHiring: () => void;
  onManagePosts: () => void;
  onOpenJob: (jobId: string) => void;
  reviews: PublicProfileReview[];
}) {
  const neededServices = uniqueList([
    ...(completion?.hiring.neededServices ?? []),
    ...(completion?.hiring.customNeededServices ?? []),
  ]);
  const activeJobs = jobs.filter((job) => ['open', 'reviewing'].includes(job.status));
  const hiring = completion?.hiring;

  return (
    <>
      <ProfileSection title="Complete profile">
        {shouldShowVerificationPanel(completion) ? (
          <VerificationStatusPanel status={completion.verification} onAction={onAction} />
        ) : null}
        {completion && !completion.coreComplete ? (
          <ProfileCompletionCard completion={completion.coreCompletion} mode="core" onAction={onAction} />
        ) : completion?.hiringCompletion ? (
          <ProfileCompletionCard completion={completion.hiringCompletion} mode="hiring" onAction={onAction} />
        ) : null}
      </ProfileSection>

      <ProfileSection title="Hiring Introduction" onEdit={onCompleteHiring}>
        {hiring?.headline || hiring?.bio ? (
          <ProfileHistoryCard
            description={hiring.bio || 'Add a short intro so workers know what kind of client you are.'}
            footerLeft="Hiring Profile"
            footerRight={hiring.headline ? 'Summary set' : 'Intro set'}
            meta="Hiring Profile"
            title={hiring.headline || 'Hiring introduction'}
          />
        ) : (
          <EmptyProfilePanel
            icon="assignment-ind"
            message="Add a hiring intro. Specific job requirements belong in Job Posts."
            title="No hiring summary yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Usually Hires For / Common Needs" onEdit={onCompleteHiring}>
        {neededServices.length ? (
          <ProfilePillRow values={neededServices} />
        ) : (
          <EmptyProfilePanel
            icon="assignment"
            message="Add the broad categories you usually hire for. These are not active job posts."
            title="No common needs yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Coordination Style" onEdit={onCompleteHiring}>
        {hiring?.coordinationStyle ? (
          <ProfileHistoryCard
            description={hiring.coordinationStyle}
            footerLeft="Profile default"
            footerRight="Can vary by job"
            meta="Used only as a starting point for new job posts"
            title="Coordination style"
          />
        ) : (
          <EmptyProfilePanel
            icon="chat-bubble-outline"
            message="Add how you usually coordinate with workers. Each Job Post can still use its own details."
            title="No coordination style yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Preferred Coordination Time" onEdit={onCompleteHiring}>
        {hiring?.preferredSchedule ? (
          <ProfileHistoryCard
            description={hiring.preferredSchedule}
            footerLeft="Profile default"
            footerRight="Can vary by job"
            meta="Used only as a starting point for new job posts"
            title="Preferred coordination time"
          />
        ) : (
          <EmptyProfilePanel
            icon="schedule"
            message="Add when you usually coordinate with workers. Each Job Post can still set its own schedule."
            title="No preferred time yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Client Reviews">
        {reviews.length ? (
          reviews.slice(0, 3).map((review) => (
            <ReviewCard
              body={review.comment || 'No written feedback.'}
              key={review.id}
              rating={review.rating.toFixed(1)}
              title="Worker feedback"
            />
          ))
        ) : (
          <EmptyProfilePanel
            icon="rate-review"
            message="Worker reviews appear after completed marketplace interactions."
            title="No worker reviews yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Hiring History">
        {history.length ? (
          history.slice(0, 4).map((item) => (
            <ProfileHistoryCard
              description={item.serviceLabel || item.category || 'Completed marketplace hire'}
              footerLeft={item.locationText || 'Barangay area'}
              footerRight="Completed"
              key={item.id}
              meta="Completed hire"
              rightLabel={formatShortDate(item.completedAt)}
              title={item.title}
            />
          ))
        ) : (
          <EmptyProfilePanel
            icon="history"
            message="Completed hires will appear here after marketplace jobs are finished."
            title="No hiring history yet"
          />
        )}
      </ProfileSection>

      <ProfileSection title="Job Posts">
        {activeJobs.length ? (
          <>
            {activeJobs.slice(0, 4).map((job) => (
              <ProfileHistoryCard
                description={job.description}
                footerLeft={job.locationText ?? job.barangay ?? 'Location to coordinate'}
                footerRight={job.acceptedProviderId ? 'Worker hired' : formatWorkersNeeded(job)}
                key={job.id}
                meta={`Active job post - ${formatJobStatus(job.status)}`}
                onPress={() => onOpenJob(job.id)}
                rightLabel={formatShortDate(job.createdAt)}
                title={formatJobPostTitle({
                  title: job.title,
                  serviceNeeded: job.serviceNeeded,
                  category: job.category,
                })}
              />
            ))}
            <ProfileHistoryCard
              description="Open Post Dashboard when you need to manage job posts."
              footerLeft="Post Dashboard"
              footerRight="Job posts"
              meta="Post Dashboard"
              onPress={onManagePosts}
              title="Open Post Dashboard"
            />
          </>
        ) : (
          <EmptyProfilePanel
            icon="history"
            message="Active job posts will appear here. Open Post Dashboard for post management."
            title="No active job posts"
          />
        )}
      </ProfileSection>
    </>
  );
}

function getWorkMetrics({
  completion,
  reviews,
  services,
}: {
  completion: ProfileCompletionStatus | null;
  reviews: PublicProfileReview[];
  services: ProviderService[];
}): MetricItem[] {
  return [
    { icon: 'star', label: 'Rating', value: formatAverageRating(reviews) },
    { icon: 'rate-review', label: 'Reviews', value: String(reviews.length) },
    { icon: 'handyman', label: 'Offered', value: String(services.filter((service) => service.isActive).length) },
    { icon: 'schedule', label: 'Availability', value: shortMetricText(completion?.work.availability) },
  ];
}

function getHiringMetrics({
  jobs,
  reviews,
}: {
  jobs: JobSummary[];
  reviews: PublicProfileReview[];
}): MetricItem[] {
  const openJobs = jobs.filter((job) => ['open', 'reviewing', 'in_progress'].includes(job.status));

  return [
    { icon: 'star', label: 'Client rating', value: formatAverageRating(reviews) },
    { icon: 'groups', label: 'Hired', value: String(jobs.filter((job) => job.acceptedProviderId).length) },
    { icon: 'business-center', label: 'Jobs posted', value: String(jobs.length) },
    { icon: 'assignment', label: 'Open jobs', value: String(openJobs.length) },
  ];
}

function getVerificationBadgeIcon(completion: ProfileCompletionStatus | null) {
  if (completion?.verification.status === 'approved') return 'verified';
  if (completion?.verification.status === 'pending') return 'schedule';
  return 'warning-amber';
}

function shouldShowVerificationPanel(completion: ProfileCompletionStatus | null): completion is ProfileCompletionStatus {
  return Boolean(completion?.verification && completion.verification.status !== 'approved');
}

function getModeStepsLabel(completion: ProfileCompletionStatus['workCompletion'] | undefined) {
  if (!completion) return 'Not set up';
  if (completion.state === 'not_set_up') return 'Not set up';
  return `${completion.completedSteps}/${completion.totalSteps}`;
}

function formatCredentialStatus(status: CredentialSummary['status']) {
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Needs update';
  return 'Pending review';
}

function getInitials(name: string) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return initials || 'K';
}

function formatAverageRating(reviews: PublicProfileReview[]) {
  if (!reviews.length) return '-';
  return (reviews.reduce((total, review) => total + review.rating, 0) / reviews.length).toFixed(1);
}

function formatShortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Today';

  const today = new Date();
  if (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  ) {
    return 'Today';
  }

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatJobStatus(status: JobSummary['status']) {
  return status
    .split('_')
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(' ');
}

function formatWorkersNeeded(job: JobSummary) {
  if (!job.workersNeeded) return 'Open';
  return `${job.workersNeeded} ${job.workersNeeded === 1 ? 'worker' : 'workers'}`;
}

function shortMetricText(value: string | null | undefined) {
  const cleanValue = value?.trim();
  if (!cleanValue) return '-';
  if (cleanValue.length <= 10) return cleanValue;
  return 'Set';
}

function uniqueList(values: (string | null | undefined)[]) {
  return Array.from(
    new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value))),
  );
}

function getDiscoveryPreferenceFooter(preferences: UserPreferences | null) {
  const offeredCount =
    (preferences?.offeredServices.length ?? 0) + (preferences?.customOfferedServices.length ?? 0);
  const neededCount =
    (preferences?.neededServices.length ?? 0) + (preferences?.customNeededServices.length ?? 0);

  if (!offeredCount && !neededCount) return 'No preferences yet';
  return `${offeredCount} offered - ${neededCount} needed`;
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: color.background,
    flex: 1,
  },
  content: {
    backgroundColor: color.background,
    gap: 3,
  },
  errorBand: {
    alignItems: 'flex-start',
    backgroundColor: color.warningSoft,
    flexDirection: 'row',
    gap: space.sm,
    marginHorizontal: space.xl,
    padding: space.md,
  },
  errorText: {
    ...typography.caption,
    color: color.warning,
    flex: 1,
  },
  quickSheetHeader: {
    gap: space.xs,
  },
  quickSheetTitle: {
    ...typography.sectionTitle,
    color: color.text,
    fontSize: 18,
    lineHeight: 24,
  },
  quickSheetSubtitle: {
    ...typography.caption,
    color: color.textMuted,
  },
  quickActionList: {
    gap: space.sm,
  },
  quickActionRow: {
    alignItems: 'center',
    backgroundColor: color.background,
    borderColor: color.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  quickActionIcon: {
    alignItems: 'center',
    backgroundColor: color.primarySoft,
    borderRadius: 14,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  quickActionCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  quickActionLabel: {
    ...typography.bodyMedium,
    color: color.text,
  },
  quickActionSubtitle: {
    ...typography.caption,
    color: color.textMuted,
  },
  privateToolList: {
    borderColor: color.border,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  privateToolRow: {
    alignItems: 'center',
    backgroundColor: color.background,
    flexDirection: 'row',
    gap: space.md,
    minHeight: 82,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  privateToolDivider: {
    backgroundColor: color.border,
    height: 1,
    marginLeft: 66,
  },
  privateToolIcon: {
    alignItems: 'center',
    backgroundColor: color.primarySoft,
    borderRadius: 14,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  privateToolCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  privateToolTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: space.sm,
    justifyContent: 'space-between',
  },
  privateToolTitle: {
    ...typography.bodyMedium,
    color: color.text,
    flex: 1,
  },
  privateToolAction: {
    ...typography.captionMedium,
    color: color.primary,
  },
  privateToolSubtitle: {
    ...typography.caption,
    color: color.textMuted,
  },
  privateToolMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: space['2xs'],
    minWidth: 0,
  },
  privateToolMeta: {
    ...typography.caption,
    color: color.textSubtle,
    flex: 1,
  },
  pressed: {
    opacity: 0.72,
  },
  sectionNote: {
    ...typography.captionMedium,
    color: color.textSubtle,
    marginTop: space.sm,
  },
  sectionAction: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: space.xs,
    marginTop: space.sm,
    paddingVertical: space.xs,
  },
  sectionActionText: {
    ...typography.bodyMedium,
    color: color.primary,
  },
  listingSkillSheet: {
    gap: space.md,
    paddingBottom: space.lg,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
  listingSkillTitle: {
    ...typography.sectionTitle,
    color: color.text,
  },
  listingSkillDescription: {
    ...typography.captionMedium,
    color: color.textMuted,
  },
  listingSkillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  listingSkillChip: {
    backgroundColor: color.primarySoft,
    borderColor: color.primary,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  listingSkillChipText: {
    ...typography.bodyMedium,
    color: color.primary,
  },
  listingSkillSecondary: {
    alignItems: 'center',
    paddingVertical: space.sm,
  },
  listingSkillSecondaryText: {
    ...typography.bodyMedium,
    color: color.textMuted,
  },
});
