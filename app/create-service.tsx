import { FormErrorSummary } from '@/components/FormErrorSummary';
import { useFormErrorNavigation } from '@/hooks/use-form-error-navigation';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { startServiceEdit } from '@/services/listing-edit.service';
import { getServiceRepairIssues, type ListingIssue } from '@/services/listing-repair';
import { DraftSaveStatus } from '@/components/DraftSaveStatus';
import { NoticeBanner } from '@/components/NoticeBanner';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as DocumentPicker from 'expo-document-picker';
import type { ReactNode, Ref } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BarangayPickerSheet } from '@/components/BarangayPickerSheet';
import { BottomSheet } from '@/components/BottomSheet';
import { CachedRemoteImage } from '@/components/CachedRemoteImage';
import { GroupedServicePickerSheet } from '@/components/GroupedServicePickerSheet';
import { LocationMapPreview } from '@/components/LocationMapPreview';
import { CurrentUserIdentityRow } from '@/components/profile/CurrentUserIdentity';
import { RateRangeInput } from '@/components/RateRangeInput';
import { parsePriceAmount } from '@/services/pricing';
import { Skeleton } from '@/components/Skeleton';
import {
  getServiceTagsForCategory,
  SERVICE_POST_CATEGORIES,
  SERVICE_POST_OPTIONS_BY_CATEGORY,
} from '@/constants/service-post-options';
import {
  getCategoryForMvpService,
  getDiscoveryGroupForService,
  getStoredMvpServiceOption,
  OTHER_SERVICE_CATEGORY_VALUE,
} from '@/constants/service-taxonomy';
import {
  buildListingClassification,
  checkBlockedServiceText,
  MAX_CUSTOM_SERVICE_LENGTH,
  normalizeSkillList,
  resolveInitialClassification,
  suggestServicesForText,
  type ClassificationSource,
  type ServiceSuggestion,
} from '@/services/service-classification';
import { color, radius, space, typography } from '@/constants/theme';
import { useDraftAutosave } from '@/hooks/use-draft-autosave';
import { useProfile } from '@/hooks/use-profile';
import { validateRateRange } from '@/services/marketplace.helpers';
import { getMyProfileCompletion } from '@/services/profile-completion.service';
import { getServiceDraft, saveServiceDraft } from '@/services/service-draft.service';
import { type ServicePhotoAsset, uploadServicePhotos } from '@/services/service-photo.service';
import type {
  CreateServiceInput,
  ExperienceLevel,
  ProviderService,
  RateType,
  ServiceDraftSummary,
  UpsertServiceDraftInput,
} from '@/types/marketplace.types';
import { showAlert } from '@/utils/alert';

const MAX_SERVICE_PHOTOS = 10;
const MAX_SERVICE_TITLE_LENGTH = 80;
/** Above this many Work Profile skills, the chooser gains a search box. */
const SKILL_FILTER_THRESHOLD = 6;

const EXPERIENCE_OPTIONS: { value: ExperienceLevel; label: string }[] = [
  { value: 'any', label: 'Any level' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'experienced', label: 'Experienced' },
];

type ServiceDraftErrors = Partial<
  Record<'category' | 'customCategory' | 'title' | 'description' | 'locationText' | 'rateMin', string>
>;

function parsePositiveNumber(value: string) { return parsePriceAmount(value); }

function hasMeaningfulDraft(input: UpsertServiceDraftInput) {
  return Boolean(
    input.category?.trim() ||
      input.customCategory?.trim() ||
      input.priceInput?.minimum?.trim() || input.priceInput?.maximum?.trim() ||
    input.title?.trim() ||
      input.description?.trim() ||
      input.tags?.length ||
      input.photoUrls?.length ||
      input.availabilityText?.trim() ||
      input.rateText?.trim() ||
      input.rateMin ||
      input.rateMax ||
      input.certificationNote?.trim() ||
      input.rateType !== 'per_service' ||
      input.rateNegotiable ||
      input.experienceLevel !== 'any' ||
      input.certificationAvailable ||
      input.allowMessages === false ||
      input.autoReplyEnabled ||
      input.autoPauseEnabled
  );
}

export default function CreateServiceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    draftId?: string | string[];
    reloadDraft?: string | string[];
    serviceId?: string | string[];
    returnTo?: string | string[];
    focus?: string | string[];
    /** Work Profile skill this listing was started from ("Create listing"). */
    skill?: string | string[];
  }>();
  const initialDraftId = getParamValue(params.draftId);
  const reloadDraft = getParamValue(params.reloadDraft);
  const routeServiceId = getParamValue(params.serviceId);
  const [serviceId, setServiceId] = useState(routeServiceId);
  const returnTo = getParamValue(params.returnTo);
  const focusTarget = getParamValue(params.focus);
  const originSkill = getParamValue(params.skill);
  const scrollRef = useRef<ScrollView>(null);
  const rateRangeOffsetRef = useRef<number | null>(null);
  const handledFocusRef = useRef(false);
  const defaultsAppliedRef = useRef(false);
  const { profile, loading } = useProfile();
  const [category, setCategory] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [availability, setAvailability] = useState('');
  const [hasUserEdits, setHasUserEdits] = useState(false);
  const [revision, setRevision] = useState<number | undefined>();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryLoad, setRetryLoad] = useState(0);
  const [repairIssues, setRepairIssues] = useState<ListingIssue[]>([]);
  const [rate, setRate] = useState('');
  const [rateMin, setRateMin] = useState('');
  const [rateMax, setRateMax] = useState('');
  const [rateType, setRateType] = useState<RateType>('per_service');
  const [rateNegotiable, setRateNegotiable] = useState(false);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('any');
  const [certificationAvailable, setCertificationAvailable] = useState(false);
  const [certificationNote, setCertificationNote] = useState('');
  const [allowMessages, setAllowMessages] = useState(true);
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false);
  const [autoPauseEnabled, setAutoPauseEnabled] = useState(false);
  const [errors, setErrors] = useState<ServiceDraftErrors>({});
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [servicePickerVisible, setServicePickerVisible] = useState(false);
  // Profile-driven classification state. `classificationSource` drives the
  // provenance line under "Listed under" so the resident can always see where
  // the classification came from and change it.
  const [classificationSource, setClassificationSource] = useState<ClassificationSource | null>(null);
  const [workProfileSkills, setWorkProfileSkills] = useState<string[]>([]);
  const [skillChooserVisible, setSkillChooserVisible] = useState(false);
  const [customSheetVisible, setCustomSheetVisible] = useState(false);
  const [customServiceText, setCustomServiceText] = useState('');
  // Only surfaced once the chooser would otherwise become a long chip wall.
  const [skillFilter, setSkillFilter] = useState('');
  const [barangayPickerVisible, setBarangayPickerVisible] = useState(false);
  const [moreOptionsVisible, setMoreOptionsVisible] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(initialDraftId ?? null);
  const [draftHydrated, setDraftHydrated] = useState(!initialDraftId && !serviceId);
  const [loadingDraft, setLoadingDraft] = useState(Boolean(initialDraftId));
  const [loadingService, setLoadingService] = useState(Boolean(serviceId));
  const [savingService, setSavingService] = useState(false);
  const [photoFolderId] = useState(() => `service-draft-${Date.now()}`);
  const [locationBarangay, setLocationBarangay] = useState(profile?.barangay || 'Barangay San Pedro');
  // Follow the profile barangay when it loads or changes, adjusting while
  // rendering rather than in an effect one commit late.
  const [syncedProfileBarangay, setSyncedProfileBarangay] = useState(profile?.barangay);
  if (profile?.barangay !== syncedProfileBarangay) {
    setSyncedProfileBarangay(profile?.barangay);
    if (profile?.barangay) setLocationBarangay(profile.barangay);
  }
  const locationText = locationBarangay;
  const tagOptions = useMemo(() => getServiceTagsForCategory(category), [category]);
  const selectedTagsText = useMemo(() => tags.join(', '), [tags]);
  const serviceGroup = getCategoryForMvpService(category);
  const isCustomService = category === OTHER_SERVICE_CATEGORY_VALUE;
  /** Display group for the "Listed under" line, e.g. "Baking · Food & Baking". */
  const discoveryGroup = getDiscoveryGroupForService(category);
  const classificationLabel = isCustomService ? customCategory.trim() : category;
  const customServiceBlocked = checkBlockedServiceText(customServiceText).blocked;
  const customSuggestions = useMemo(
    () => customServiceBlocked ? [] : suggestServicesForText(customServiceText),
    [customServiceBlocked, customServiceText],
  );
  const visibleWorkProfileSkills = useMemo(() => {
    const needle = skillFilter.trim().toLowerCase();
    if (!needle) return workProfileSkills;
    return workProfileSkills.filter((skill) => skill.toLowerCase().includes(needle));
  }, [skillFilter, workProfileSkills]);
  /**
   * Plain-language provenance. Residents should never have to guess whether a
   * value was their choice or the app's.
   */
  const classificationProvenance = (() => {
    // A hydrated draft or listing owns its stored classification, so treat it
    // as `existing` unless the resident has changed it in this session.
    const effectiveSource =
      classificationSource ?? ((initialDraftId || serviceId) && category ? 'existing' : null);

    switch (effectiveSource) {
      case 'profile-origin':
      case 'single-skill':
        return 'Based on your Work Profile';
      case 'suggestion':
        return 'Matched from what you typed';
      case 'custom':
        return 'Listed as you wrote it';
      case 'existing':
        return 'Saved with this listing';
      default:
        return null;
    }
  })();

  const scrollToRateRange = useCallback(() => {
    if (loading || loadingDraft || loadingService || focusTarget !== 'rate-range' || handledFocusRef.current) return;
    if (rateRangeOffsetRef.current === null) return;

    handledFocusRef.current = true;
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        animated: true,
        y: Math.max(rateRangeOffsetRef.current! - space.md, 0),
      });
    });
  }, [focusTarget, loading, loadingDraft, loadingService]);

  useEffect(() => {
    handledFocusRef.current = false;
  }, [focusTarget]);

  useEffect(() => {
    scrollToRateRange();
  }, [scrollToRateRange]);

  const openCustomService = useCallback((wording: string) => {
    setCustomServiceText(wording);
    setSkillChooserVisible(false);
    setSkillFilter('');
    setCustomSheetVisible(true);
  }, []);

  /**
   * Seeds a NEW listing from the resident's Work Profile.
   *
   * Classification comes from `resolveInitialClassification`, which will
   * preselect a sole canonical skill. Custom skills use the same confirmation
   * sheet as newly typed wording. Drafts and existing listings skip this entirely
   * so a stored classification is never re-inferred.
   */
  useEffect(() => {
    if (initialDraftId || serviceId || defaultsAppliedRef.current || loading) return;
    let active = true;

    getMyProfileCompletion().then((result) => {
      if (!active || result.error || !result.data) return;

      const { work } = result.data;
      defaultsAppliedRef.current = true;

      const { skills, customSkills } = normalizeSkillList({
        skills: work.offeredServices,
        customSkills: work.customOfferedServices,
      });
      setWorkProfileSkills([...skills, ...customSkills]);

      const resolved = resolveInitialClassification({
        customWorkProfileSkills: customSkills,
        originSkill,
        workProfileSkills: skills,
      });

      if (resolved.canonicalService) {
        setCategory((current) => current || resolved.canonicalService || current);
        setClassificationSource(resolved.source);
      } else if (resolved.customSkill) {
        openCustomService(resolved.customSkill);
      } else if (resolved.needsChooser) {
        setSkillChooserVisible(true);
      }

      setAvailability((current) => current || work.availability);
      setLocationBarangay((current) =>
        current && current !== profile?.barangay && current !== 'Barangay San Pedro'
          ? current
          : work.serviceArea || current,
      );
    });

    return () => {
      active = false;
    };
  }, [initialDraftId, loading, openCustomService, originSkill, profile?.barangay, serviceId]);

  useEffect(() => {
    if (!initialDraftId && !routeServiceId) return;
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoadingDraft(true); setDraftHydrated(false); setLoadError(null); setErrors({});
      try {
        const result = initialDraftId ? await getServiceDraft(initialDraftId) : await startServiceEdit(routeServiceId!);
        if (!active) return;
        if (result.error || !result.data) { setLoadError(result.error ?? 'Could not load your draft.'); return; }
      hydrateService(result.data, {
        setAllowMessages,
        setAutoPauseEnabled,
        setAutoReplyEnabled,
        setAvailability,
        setCategory,
        setCertificationAvailable,
        setCertificationNote,
        setCustomCategory,
        setDescription,
        setExperienceLevel,
        setLocationBarangay,
        setPhotoUrls,
        setRate,
        setRateMax,
        setRateMin,
        setRateNegotiable,
        setRateType,
        setTags,
        setTitle,
      });
        setDraftId(result.data.id); setRevision(result.data.revision); setServiceId(result.data.sourceListingId ?? undefined);
        setRepairIssues(result.data.sourceListingId ? getServiceRepairIssues(result.data) : []);
        setDraftHydrated(true);
      } catch { if (active) setLoadError('Could not load your draft. Check your connection and retry.'); }
      finally { if (active) { setLoadingDraft(false); setLoadingService(false); } }
    })();
    return () => { active = false; };
  }, [initialDraftId, reloadDraft, routeServiceId, retryLoad]);

  const selectCategory = (value: string, source: ClassificationSource = 'chooser') => {
    setHasUserEdits(true);
    setCategory(value);
    setCustomCategory('');
    setTags([]);
    setClassificationSource(source);
    setErrors((current) => ({ ...current, category: undefined, customCategory: undefined }));
  };

  /** Opens the "Something else" sheet, seeded with any existing wording. */
  const openCustomSheet = () => openCustomService(customCategory);

  /**
   * Accepts a deterministic suggestion. The canonical service becomes the
   * primary classification and the resident's own wording is preserved for
   * display and search, so "Birthday cakes" stays visible under Baking.
   */
  const acceptSuggestion = (suggestion: ServiceSuggestion) => {
    if (customServiceBlocked) return;
    const wording = customServiceText.trim();
    setCategory(suggestion.service);
    setTags([]);
    setCustomCategory(
      wording.toLowerCase() === suggestion.service.toLowerCase() ? '' : wording,
    );
    setClassificationSource('suggestion');
    setCustomSheetVisible(false);
    setErrors((current) => ({ ...current, category: undefined, customCategory: undefined }));
  };

  /**
   * Keeps the resident's wording as a genuinely unknown service. It publishes
   * normally and stays reachable through free-text Search and More services.
   */
  const keepCustomService = () => {
    const wording = customServiceText.trim();

    if (!wording) {
      setErrors((current) => ({ ...current, customCategory: 'Describe the service you offer.' }));
      return;
    }

    if (customServiceBlocked) return;

    setCategory(OTHER_SERVICE_CATEGORY_VALUE);
    setCustomCategory(wording);
    setTags([]);
    setClassificationSource('custom');
    setCustomSheetVisible(false);
    setErrors((current) => ({ ...current, category: undefined, customCategory: undefined }));
  };

  const clearError = (key: keyof ServiceDraftErrors) => {
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const toggleTag = (tag: string) => {
    setHasUserEdits(true);
    setTags((current) => {
      if (current.includes(tag)) return current.filter((item) => item !== tag);
      if (current.length >= 4) return current;
      return [...current, tag];
    });
  };

  const buildServiceDraftInput = useCallback((): UpsertServiceDraftInput => {
    const parsedRateMin = parsePositiveNumber(rateMin);
    const parsedRateMax = parsePositiveNumber(rateMax);

    return {
      category,
      customCategory: customCategory.trim(),
      title,
      description,
      tags,
      photoUrls,
      availabilityText: availability,
      rateText: rate,
      priceInput: { minimum: rateMin, maximum: rateMax },
      rateMin: Number.isNaN(parsedRateMin) ? null : parsedRateMin,
      rateMax: Number.isNaN(parsedRateMax) ? null : parsedRateMax,
      rateType,
      rateNegotiable,
      experienceLevel,
      certificationAvailable,
      certificationNote,
      barangay: locationText,
      locationText,
      allowMessages,
      autoReplyEnabled,
      autoPauseEnabled,
    };
  }, [
    allowMessages,
    autoPauseEnabled,
    autoReplyEnabled,
    availability,
    category,
    certificationAvailable,
    certificationNote,
    customCategory,
    description,
    experienceLevel,
    locationText,
    photoUrls,
    rate,
    rateMax,
    rateMin,
    rateNegotiable,
    rateType,
    tags,
    title,
  ]);

  const serviceDraftInput = useMemo(() => buildServiceDraftInput(), [buildServiceDraftInput]);
  const { flush: flushDraft, saveStatus, saveError, hasUnsavedChanges, discardPending } = useDraftAutosave({
    draftId,
    revision, onRevisionChange: setRevision,
    enabled: !loading && !loadingDraft && !loadingService && !loadError && (Boolean(draftId) || hasUserEdits),
    hydrated: draftHydrated,
    input: serviceDraftInput,
    isMeaningful: hasMeaningfulDraft,
    onDraftIdChange: setDraftId,
    saveDraft: saveServiceDraft,
  });
  const leaveDialog = useUnsavedChanges(hasUnsavedChanges, { message:'Changes that have not saved will be discarded. Your public listing stays unchanged.', onDiscard:discardPending });

  /**
   * Normalizes the chosen classification before it is stored.
   *
   * A confirmed specialty keeps the canonical service as the primary
   * classification and the resident's wording in `customCategory`; only a
   * genuinely unknown service uses the `Other service` sentinel. The resident's
   * wording is also carried into `tags` so free-text Search can find it.
   */
  const buildServiceInput = (): CreateServiceInput => {
    const classification = buildListingClassification({
      canonicalService: isCustomService ? null : category,
      customWording: customCategory,
    });

    return {
      ...serviceDraftInput,
      category: classification.category,
      customCategory: classification.customCategory ?? '',
      title,
      tags: Array.from(
        new Set(
          [
            getCategoryForMvpService(classification.category),
            getDiscoveryGroupForService(classification.category),
            classification.category === OTHER_SERVICE_CATEGORY_VALUE ? null : classification.category,
            classification.customCategory,
            ...tags,
          ].filter((value): value is string => Boolean(value)),
        ),
      ),
    };
  };

  const errorNavigation = useFormErrorNavigation(scrollRef, { category:() => setServicePickerVisible(true), customCategory:() => openCustomSheet(), locationText:() => setBarangayPickerVisible(true) });

  const onNext = async () => {
    if (uploadingPhotos) {
      showAlert('Add Photos', 'Wait for the photos to finish uploading.');
      return;
    }
    const serviceInput = buildServiceInput();
    const validation: ServiceDraftErrors = {};
    if (!category.trim()) validation.category = 'Choose the main service for this listing.';
    if (isCustomService && !customCategory.trim()) {
      validation.customCategory = 'Describe the service you offer.';
    }
    // The custom escape hatch must not become a way around product scope, so
    // re-check at publish time as well as on entry.
    if (isCustomService) {
      const blocked = checkBlockedServiceText(customCategory);
      if (blocked.blocked) {
        validation.customCategory = 'Konektado doesn’t support this type of service yet.';
      }
    }
    if (!title.trim() || title.trim().length > 80) validation.title = 'Enter a service title of up to 80 characters.';
    if (description.trim().length > 5000) validation.description = 'Use up to 5,000 characters for the description.';
    if (!description.trim()) validation.description = 'Describe what clients can expect from this service.';
    if (!locationText.trim()) validation.locationText = 'Choose a barangay.';

    const rateRange = validateRateRange({
      min: serviceInput.rateMin,
      max: serviceInput.rateMax,
      rateType,
    });
    if (!rateRange.valid) {
      validation.rateMin = rateRange.error ?? 'Enter a valid rate range.';
    }
    setErrors(validation);

    if (Object.keys(validation).length) { errorNavigation.focusFirstError(validation); return; }

    setSavingService(true);
    const saved = await flushDraft(serviceDraftInput);
    setSavingService(false);

    if (!saved || saved.error || !saved.data) {
      showDraftSaveAlert(saved?.error);
      return;
    }

    router.push({
      pathname: '/create-service-preview',
      params: {
        draftId: saved.data.id,
        revision: String(saved.data.revision),
        returnTo,
      },
    });
  };

  if (loadError) return <SafeAreaView style={styles.safeArea}>{leaveDialog}<NoticeBanner title="Draft unavailable" message={loadError} actionLabel="Retry" onActionPress={() => setRetryLoad(value => value+1)} /><Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight:44 }}><Text>Go back</Text></Pressable></SafeAreaView>;

  if (loading || loadingDraft || loadingService) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>{leaveDialog}
        <View style={styles.header}>
          <View style={{ width: 24, height: 24 }} />
          <Skeleton height={20} width={100} />
          <View style={{ width: 24, height: 24 }} />
        </View>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <CreateServiceSkeleton />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>{leaveDialog}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
        <View style={styles.header}>
          <Pressable
            accessibilityLabel="Go back"
            accessibilityRole="button"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.headerIcon, pressed && styles.pressed]}>
            <MaterialIcons color={color.text} name="chevron-left" size={30} />
          </Pressable>
          <Text style={styles.headerTitle}>{serviceId ? 'Edit service' : 'New service post'}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={savingService || uploadingPhotos}
            onPress={onNext}
            style={({ pressed }) => [
              (savingService || uploadingPhotos) && styles.disabled,
              pressed && !savingService && !uploadingPhotos && styles.pressed,
            ]}>
            <Text style={styles.headerAction}>
              {uploadingPhotos ? 'Uploading...' : savingService ? 'Saving...' : 'Next'}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <FormErrorSummary errors={errors} onSelect={errorNavigation.focusField} />
          {serviceId ? <Text style={styles.smallHelper}>Edits stay private until Review → Save changes.</Text> : null}
          <DraftSaveStatus status={saveStatus} error={saveError} onRetry={() => { void flushDraft(); }} />
          <FormErrorSummary title="Update these details before saving" errors={Object.fromEntries(repairIssues.filter(issue => getServiceRepairIssues(serviceDraftInput).some(current => current.field === issue.field)).map(issue => [issue.field,issue.message]))} onSelect={errorNavigation.focusField} />
          <Section
            helper="Start with a clear offer. Photos and a short title help clients understand it quickly."
            title="What are you offering?">
            <CurrentUserIdentityRow subtitle={serviceId ? 'Editing a service post' : 'Creating a service post'} />

            {photoUrls.length ? (
              <View style={[styles.photoCard, uploadingPhotos && styles.disabled]}>
                <ScrollView horizontal contentContainerStyle={styles.photoStrip} showsHorizontalScrollIndicator={false}>
                  {photoUrls.map((url, index) => (
                    <View key={`${url}-${index}`} style={styles.photoTile}>
                      <CachedRemoteImage uri={url} style={styles.photoThumb} />
                      <Pressable
                        accessibilityLabel={`Remove photo ${index + 1}`}
                        accessibilityRole="button"
                        onPress={() => { setHasUserEdits(true); setPhotoUrls(current => current.filter(item => item !== url)); }}
                        style={({ pressed }) => [styles.photoRemoveButton, pressed && styles.pressed]}>
                        <MaterialIcons color={color.white} name="close" size={14} />
                      </Pressable>
                    </View>
                  ))}
                  {photoUrls.length < MAX_SERVICE_PHOTOS ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={uploadingPhotos}
                      onPress={() => void addPhotos(photoUrls, values => { setHasUserEdits(true); setPhotoUrls(values); }, setUploadingPhotos, draftId ?? photoFolderId)}
                      style={({ pressed }) => [
                        styles.photoAddTile,
                        pressed && !uploadingPhotos && styles.pressed,
                        uploadingPhotos && styles.disabled,
                      ]}>
                      <MaterialIcons color={color.verificationBlue} name="add" size={22} />
                      <Text style={styles.photoAddText}>Add more</Text>
                    </Pressable>
                  ) : null}
                </ScrollView>
                <Text style={styles.photoCountText}>
                  {uploadingPhotos ? 'Uploading photos...' : `${photoUrls.length}/10 photos added`}
                </Text>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                disabled={uploadingPhotos}
                onPress={() => void addPhotos(photoUrls, setPhotoUrls, setUploadingPhotos, draftId ?? photoFolderId)}
                style={({ pressed }) => [
                  styles.photoCard,
                  styles.photoCardEmpty,
                  pressed && !uploadingPhotos && styles.pressed,
                  uploadingPhotos && styles.disabled,
                ]}>
                <View style={styles.photoIcon}>
                  <MaterialIcons color={color.verificationBlue} name="add-to-photos" size={22} />
                </View>
                <Text style={styles.photoTitle}>{uploadingPhotos ? 'Uploading Photos' : 'Add Photos'}</Text>
              </Pressable>
            )}
            <Text style={styles.helperText}>
              <Text style={styles.helperStrong}>Optional</Text>, but photos help clients understand your past work.
            </Text>

            <Field
              error={errors.title}
              helperText={`${title.length}/${MAX_SERVICE_TITLE_LENGTH} characters. Keep it short and searchable.`}
              inputRef={errorNavigation.register('title')}
              errorId="service-title-error"
              label="Service title"
              maxLength={MAX_SERVICE_TITLE_LENGTH}
              multiline
              onChangeText={(value) => {
                setHasUserEdits(true);
                setTitle(value);
                clearError('title');
              }}
              placeholder="Example: Custom birthday cakes for any occasion"
              value={title}
            />

            <Field
              error={errors.description}
              inputRef={errorNavigation.register('description')}
              errorId="service-description-error"
              label="Description"
              maxLength={5000}
              multiline
              onChangeText={(value) => {
                setHasUserEdits(true);
                setDescription(value);
                clearError('description');
              }}
              placeholder="Tell clients what you offer, what is included, and how you work"
              value={description}
            />
          </Section>

          <Section
            helper="Tell clients when you can help and the barangay you serve."
            title="Availability and location">
            <Field
              helperText="Keep this short and practical so clients know when to message."
              label="Availability"
              onChangeText={(value) => { setHasUserEdits(true); setAvailability(value); }}
              placeholder="Example: Weekends and weekday afternoons"
              value={availability}
            />
            <View style={styles.group}>
              <Text style={styles.label}>Barangay / general location</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setBarangayPickerVisible(true)}
                style={({ pressed }) => [
                  styles.selectBox,
                  errors.locationText && styles.inputErrorBorder,
                  pressed && styles.pressed,
                ]}>
                <Text style={[styles.selectText, !locationText && styles.placeholderText]} numberOfLines={1}>
                  {locationText || 'Choose barangay'}
                </Text>
                <MaterialIcons color={color.verificationBlue} name="keyboard-arrow-down" size={24} />
              </Pressable>
              <Text style={styles.smallHelper}>Only your barangay is shown publicly.</Text>
              <FieldError message={errors.locationText} />
            </View>
            <LocationMapPreview />
          </Section>

          <View
            onLayout={(event) => {
              rateRangeOffsetRef.current = event.nativeEvent.layout.y;
              scrollToRateRange();
            }}>
            <Section
              helper="Set a clear rate range. Final details can still be discussed in Messages."
              title="Your price">
              <RateRangeInput ref={errorNavigation.register('rateMin')}
                error={errors.rateMin}
                label="Rate range"
                maxValue={rateMax}
                minValue={rateMin}
                negotiable={rateNegotiable}
                onMaxChange={(value) => {
                  setHasUserEdits(true);
                  setRateMax(value);
                  clearError('rateMin');
                }}
                onMinChange={(value) => {
                  setHasUserEdits(true);
                  setRateMin(value);
                  clearError('rateMin');
                }}
                onNegotiableChange={value => { setHasUserEdits(true); setRateNegotiable(value); }}
                onRateTypeChange={value => { setHasUserEdits(true); setRateType(value); }}
                previewPrefix="Service rate"
                rateType={rateType}
              />
              <Field
                helperText="Optional. Mention useful details such as supplies or materials."
                label="Rate note"
                onChangeText={(value) => { setHasUserEdits(true); setRate(value); }}
                placeholder="Example: Cleaning supplies included"
                value={rate}
              />
            </Section>
          </View>

          {/*
            Classification sits below the offer itself: residents describe what
            they sell first, and only then confirm how it is listed. It is
            always shown and always changeable — never invisible magic.
          */}
          <Section
            helper="This is how clients find your listing in Search. Choose the main service; extras can stay in the title, description, or tags."
            title="Listed under">
            <View style={styles.group}>
              {classificationLabel ? (
                <View style={styles.classificationCard}>
                  <View style={styles.classificationTextGroup}>
                    <Text style={styles.classificationValue} numberOfLines={2}>
                      {discoveryGroup && !isCustomService
                        ? `${classificationLabel} · ${discoveryGroup}`
                        : classificationLabel}
                    </Text>
                    {classificationProvenance ? (
                      <Text style={styles.classificationProvenance}>{classificationProvenance}</Text>
                    ) : null}
                    {isCustomService ? (
                      <Text style={styles.smallHelper}>
                        New services are listed exactly as you wrote them. Clients can still find this
                        through search and More services.
                      </Text>
                    ) : null}
                  </View>
                  <Pressable
                    accessibilityLabel="Change how this listing is listed"
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() =>
                      workProfileSkills.length > 1
                        ? setSkillChooserVisible(true)
                        : setServicePickerVisible(true)
                    }
                    style={({ pressed }) => [styles.classificationChange, pressed && styles.pressed]}>
                    <Text style={styles.classificationChangeText}>Change</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    workProfileSkills.length > 1
                      ? setSkillChooserVisible(true)
                      : setServicePickerVisible(true)
                  }
                  style={({ pressed }) => [
                    styles.selectBox,
                    errors.category && styles.inputErrorBorder,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={[styles.selectText, styles.placeholderText]} numberOfLines={1}>
                    Choose the main service
                  </Text>
                  <MaterialIcons color={color.verificationBlue} name="keyboard-arrow-down" size={24} />
                </Pressable>
              )}
              <FieldError message={errors.category ?? errors.customCategory} />
            </View>

            <View style={styles.group}>
              <Pressable
                accessibilityRole="button"
                onPress={openCustomSheet}
                style={({ pressed }) => [styles.chip, isCustomService && styles.chipActive, pressed && styles.pressed]}>
                <Text style={[styles.chipText, isCustomService && styles.chipTextActive]}>
                  Something else
                </Text>
              </Pressable>
              <Text style={styles.smallHelper}>
                Use this if your service is not on the list. Type it in your own words.
              </Text>
            </View>

            <View style={styles.group}>
              <Text style={styles.label}>Helpful tags</Text>
              <Text style={styles.smallHelper}>
                Choose up to 4 tags to help clients understand this service.
              </Text>
              {tagOptions.length ? (
                <View style={styles.chipWrap}>
                  {tagOptions.map((tag) => {
                    const active = tags.includes(tag);
                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        key={tag}
                        onPress={() => toggleTag(tag)}
                        style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{tag}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View
                  accessibilityLabel="Select a service to show available tags"
                  accessibilityRole="text"
                  style={styles.tagEmptyBox}>
                  <View style={styles.tagEmptyIcon}>
                    <MaterialIcons color={color.textSubtle} name="local-offer" size={18} />
                  </View>
                  <Text style={styles.tagEmptyText}>Choose a service to see helpful tags.</Text>
                </View>
              )}
              <Text style={styles.smallHelper}>{selectedTagsText || 'No helpful tags added yet'}</Text>
            </View>
          </Section>

          <Section
            helper="Add optional details only when they help clients decide."
            title="Additional details">
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: moreOptionsVisible }}
              onPress={() => setMoreOptionsVisible((visible) => !visible)}
              style={({ pressed }) => [styles.moreOptionsButton, pressed && styles.pressed]}>
              <View style={styles.flex}>
                <Text style={styles.moreOptionsTitle}>More options</Text>
                <Text style={styles.smallHelper}>Experience, certificates, and message settings.</Text>
              </View>
              <MaterialIcons
                color={color.verificationBlue}
                name={moreOptionsVisible ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                size={24}
              />
            </Pressable>

            {moreOptionsVisible ? (
              <View style={styles.moreOptionsContent}>
                <View style={styles.group}>
                  <Text style={styles.label}>Experience level</Text>
                  <View style={styles.chipWrap}>
                    {EXPERIENCE_OPTIONS.map((option) => (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: experienceLevel === option.value }}
                        key={option.value}
                        onPress={() => { setHasUserEdits(true); setExperienceLevel(option.value); }}
                        style={({ pressed }) => [
                          styles.chip,
                          experienceLevel === option.value && styles.chipActive,
                          pressed && styles.pressed,
                        ]}>
                        <Text style={[styles.chipText, experienceLevel === option.value && styles.chipTextActive]}>
                          {option.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                <ToggleRow
                  description="Only safe certificate details are shown publicly. Uploaded documents stay private."
                  label="Certification available"
                  onValueChange={value => { setHasUserEdits(true); setCertificationAvailable(value); }}
                  value={certificationAvailable}
                />
                {certificationAvailable ? (
                  <Field
                    label="Certification note"
                    onChangeText={(value) => { setHasUserEdits(true); setCertificationNote(value); }}
                    placeholder="Example: TESDA certificate available for admin review"
                    value={certificationNote}
                  />
                ) : null}
                <View style={styles.optionsGroup}>
                  <Text style={styles.optionsTitle}>Listing options</Text>
                  <Text style={styles.smallHelper}>Control how residents can respond to this service post.</Text>
                  <ToggleRow
                    description="Let verified residents contact you from this service post."
                    label="Allow messages"
                    onValueChange={value => { setHasUserEdits(true); setAllowMessages(value); }}
                    value={allowMessages}
                  />
                </View>
              </View>
            ) : null}
          </Section>
        </ScrollView>
      </KeyboardAvoidingView>

      <GroupedServicePickerSheet
        categories={[...SERVICE_POST_CATEGORIES]}
        description="Pick the one service this listing will highlight"
        onClose={() => setServicePickerVisible(false)}
        onSelect={selectCategory}
        searchPlaceholder="Search services"
        selectedCategory={serviceGroup}
        selectedService={category}
        servicesByCategory={SERVICE_POST_OPTIONS_BY_CATEGORY}
        title="Choose service"
        visible={servicePickerVisible}
      />
      {/*
        Shown to residents whose Work Profile lists several skills. Picking the
        primary service here replaces the old silent `offeredServices[0]` guess.
      */}
      <BottomSheet
        onClose={() => {
          setSkillChooserVisible(false);
          setSkillFilter('');
        }}
        visible={skillChooserVisible}>
        <View style={styles.sheetContent}>
          <Text style={styles.sheetTitle}>What are you offering?</Text>
          <Text style={styles.sheetDescription}>Based on your Work Profile</Text>
          {workProfileSkills.length > SKILL_FILTER_THRESHOLD ? (
            <TextInput
              onChangeText={(value) => { setHasUserEdits(true); setSkillFilter(value); }}
              placeholder="Search your skills"
              placeholderTextColor={color.textSubtle}
              style={styles.sheetInput}
              value={skillFilter}
            />
          ) : null}
          <View style={styles.chipWrap}>
            {visibleWorkProfileSkills.map((skill) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: category === skill }}
                key={skill}
                onPress={() => {
                  const canonical = getStoredMvpServiceOption(skill);
                  if (!canonical) {
                    openCustomService(skill);
                    return;
                  }
                  selectCategory(canonical, 'chooser');
                  setSkillChooserVisible(false);
                  setSkillFilter('');
                }}
                style={({ pressed }) => [
                  styles.chip,
                  category === skill && styles.chipActive,
                  pressed && styles.pressed,
                ]}>
                <Text style={[styles.chipText, category === skill && styles.chipTextActive]}>
                  {skill}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={openCustomSheet}
            style={({ pressed }) => [styles.sheetSecondaryAction, pressed && styles.pressed]}>
            <MaterialIcons color={color.verificationBlue} name="add" size={18} />
            <Text style={styles.sheetSecondaryActionText}>Something else</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setSkillChooserVisible(false);
              setServicePickerVisible(true);
            }}
            style={({ pressed }) => [styles.sheetSecondaryAction, pressed && styles.pressed]}>
            <MaterialIcons color={color.verificationBlue} name="list" size={18} />
            <Text style={styles.sheetSecondaryActionText}>Browse all services</Text>
          </Pressable>
        </View>
      </BottomSheet>

      {/*
        "Something else": the resident types in their own words, and matching is
        deterministic. Suggestions are offered, never auto-applied, and clearly
        excluded trades are refused with a plain message instead of being
        silently dropped or filed under a generic repair category.
      */}
      <BottomSheet onClose={() => setCustomSheetVisible(false)} visible={customSheetVisible}>
        <View style={styles.sheetContent}>
          <Text style={styles.sheetTitle}>What do you call this service?</Text>
          <Text style={styles.sheetDescription}>
            Type it the way you would say it, for example &quot;gumagawa ako ng cake&quot;.
          </Text>
          <TextInput
            autoFocus
            maxLength={MAX_CUSTOM_SERVICE_LENGTH}
            onChangeText={(value) => {
              setCustomServiceText(value);
              clearError('customCategory');
            }}
            placeholder="Example: Balloon decoration"
            placeholderTextColor={color.textSubtle}
            style={styles.sheetInput}
            value={customServiceText}
          />

          {customServiceBlocked ? (
            <View style={styles.sheetNotice}>
              <MaterialIcons color={color.textMuted} name="info-outline" size={18} />
              <Text style={styles.sheetNoticeText}>
                Konektado doesn&apos;t support this type of service yet. Please describe a different
                service you can offer.
              </Text>
            </View>
          ) : null}

          {customSuggestions.length ? (
            <View style={styles.group}>
              <Text style={styles.label}>Did you mean?</Text>
              <View style={styles.chipWrap}>
                {customSuggestions.map((suggestion) => (
                  <Pressable
                    accessibilityRole="button"
                    key={suggestion.service}
                    onPress={() => acceptSuggestion(suggestion)}
                    style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
                    <Text style={styles.chipText}>{suggestion.service}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <FieldError message={errors.customCategory} />

          <Pressable
            accessibilityRole="button"
            onPress={keepCustomService}
            style={({ pressed }) => [styles.sheetPrimaryAction, pressed && styles.pressed]}>
            <Text style={styles.sheetPrimaryActionText}>
              {customSuggestions.length ? 'None of these — use my wording' : 'Use my wording'}
            </Text>
          </Pressable>
        </View>
      </BottomSheet>

      <BarangayPickerSheet
        description="Only your barangay is shown publicly."
        onClose={() => setBarangayPickerVisible(false)}
        onSelect={(value) => {
          setLocationBarangay(value);
          clearError('locationText');
        }}
        options={['Barangay San Pedro']}
        searchPlaceholder="Search barangay"
        selectedValue={locationText}
        title="Choose barangay"
        visible={barangayPickerVisible}
      />
    </SafeAreaView>
  );
}

function getParamValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0];
  return value;
}

function hydrateService(
  service: ProviderService | ServiceDraftSummary,
  setters: {
    setAllowMessages: (value: boolean) => void;
    setAutoPauseEnabled: (value: boolean) => void;
    setAutoReplyEnabled: (value: boolean) => void;
    setAvailability: (value: string) => void;
    setCategory: (value: string) => void;
    setCertificationAvailable: (value: boolean) => void;
    setCertificationNote: (value: string) => void;
    setCustomCategory: (value: string) => void;
    setDescription: (value: string) => void;
    setExperienceLevel: (value: ExperienceLevel) => void;
    setLocationBarangay: (value: string) => void;
    setPhotoUrls: (value: string[]) => void;
    setRate: (value: string) => void;
    setRateMax: (value: string) => void;
    setRateMin: (value: string) => void;
    setRateNegotiable: (value: boolean) => void;
    setRateType: (value: RateType) => void;
    setTags: (value: string[]) => void;
    setTitle: (value: string) => void;
  },
) {
  setters.setCategory(service.category ?? '');
  setters.setCustomCategory(service.customCategory ?? '');
  setters.setTitle(service.title ?? '');
  setters.setDescription(service.description ?? '');
  setters.setTags(service.tags);
  setters.setAvailability(service.availabilityText ?? '');
  setters.setRate(service.rateText ?? '');
  setters.setRateMin(('priceInput' in service ? service.priceInput?.minimum : undefined) ?? (service.rateMin ? String(service.rateMin) : ''));
  setters.setRateMax(('priceInput' in service ? service.priceInput?.maximum : undefined) ?? (service.rateMax ? String(service.rateMax) : ''));
  setters.setRateType(service.rateType);
  setters.setRateNegotiable(service.rateNegotiable);
  setters.setExperienceLevel(service.experienceLevel);
  setters.setCertificationAvailable(service.certificationAvailable);
  setters.setCertificationNote(service.certificationNote ?? '');
  setters.setAllowMessages(service.allowMessages);
  setters.setAutoReplyEnabled(service.autoReplyEnabled);
  setters.setAutoPauseEnabled(service.autoPauseEnabled);
  setters.setPhotoUrls(service.photoUrls);
  setters.setLocationBarangay(service.locationText ?? service.barangay ?? 'Barangay San Pedro');
}

function Section({
  children,
  helper,
  title,
}: {
  children: ReactNode;
  helper?: string;
  title: string;
}) {
  return (
    <View style={styles.sectionBand}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {helper ? <Text style={styles.sectionHelper}>{helper}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function Field({
  compact,
  error,
  errorId,
  inputRef,
  helperText,
  keyboardType,
  label,
  maxLength,
  multiline,
  onChangeText,
  placeholder,
  value,
}: {
  compact?: boolean;
  error?: string;
  errorId?: string;
  inputRef?: Ref<TextInput>;
  helperText?: string;
  keyboardType?: 'default' | 'numeric';
  label: string;
  maxLength?: number;
  multiline?: boolean;
  onChangeText: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  return (
    <View style={[styles.group, compact && styles.flex]}>
      <Text style={styles.label}>{label}</Text>
      {helperText ? <Text style={styles.smallHelper}>{helperText}</Text> : null}
      <TextInput
        ref={inputRef}
        accessibilityHint={error || undefined}
        {...(Platform.OS === 'web' ? { 'aria-invalid':Boolean(error), 'aria-describedby':error ? errorId : undefined } : {})}
        accessibilityLabel={label}
        keyboardType={keyboardType}
        maxLength={maxLength}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholderTextColor="#AFAFAF"
        placeholder={placeholder}
        style={[
          styles.input,
          compact && styles.compactInput,
          multiline && styles.multiline,
          multiline && maxLength ? styles.shortMultiline : null,
          error && styles.inputErrorBorder,
        ]}
        textAlignVertical={multiline ? 'top' : 'center'}
        value={value}
      />
      <FieldError message={error} id={errorId} />
    </View>
  );
}

function FieldError({ message, id }: { message?: string; id?:string }) {
  if (!message) return null;
  return <Text nativeID={id} accessibilityLiveRegion="polite" style={styles.errorText}>{message}</Text>;
}

function showDraftSaveAlert(error?: string | null) {
  if (__DEV__ && error) {
    console.warn('Service draft save failed', error);
  }

  showAlert('Draft', 'We could not save your draft. Please try again.');
}

function CreateServiceSkeleton() {
  return (
    <>
      <View style={styles.sectionBand}>
        <View style={styles.sectionHeader}>
          <Skeleton height={15} width={176} />
          <Skeleton height={10} width="86%" />
        </View>
        <View style={styles.userRowSkeleton}>
          <Skeleton height={46} width={46} borderRadius={radius.pill} />
          <View style={styles.userCopySkeleton}>
            <Skeleton height={16} width="52%" />
            <Skeleton height={12} width="38%" />
          </View>
        </View>
        <View style={styles.photoCard}>
          <Skeleton height={42} width={42} borderRadius={radius.pill} />
          <Skeleton height={16} width={88} />
        </View>
        <Skeleton height={11} width="84%" />
        {Array.from({ length: 2 }).map((_, index) => (
          <View key={index} style={styles.group}>
            <Skeleton height={14} width={index ? 88 : 58} />
            <Skeleton height={46} width="100%" borderRadius={radius.md} />
          </View>
        ))}
      </View>

      {Array.from({ length: 4 }).map((_, sectionIndex) => (
        <View key={sectionIndex} style={styles.sectionBand}>
          <View style={styles.sectionHeader}>
            <Skeleton height={15} width={sectionIndex === 0 ? 112 : 164} />
            <Skeleton height={10} width="78%" />
          </View>
          <Skeleton height={sectionIndex === 0 ? 100 : 46} width="100%" borderRadius={radius.md} />
          {sectionIndex < 3 ? <Skeleton height={46} width="100%" borderRadius={radius.md} /> : null}
        </View>
      ))}
    </>
  );
}

function ToggleRow({
  description,
  label,
  onValueChange,
  value,
}: {
  description: string;
  label: string;
  onValueChange: (value: boolean) => void;
  value: boolean;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleCopy}>
        <Text style={styles.toggleTitle}>{label}</Text>
        <Text style={styles.toggleDescription}>{description}</Text>
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: value }}
        onPress={() => onValueChange(!value)}
        style={[styles.toggleTrack, value && styles.toggleTrackOn]}>
        <View style={[styles.toggleKnob, value && styles.toggleKnobOn]} />
      </Pressable>
    </View>
  );
}

async function addPhotos(
  currentPhotos: string[],
  setPhotoUrls: (value: string[] | ((current: string[]) => string[])) => void,
  setUploadingPhotos: (value: boolean) => void,
  folderId: string,
) {
  const remaining = MAX_SERVICE_PHOTOS - currentPhotos.length;
  if (remaining <= 0) {
    showAlert('Add Photos', 'You can add up to 10 photos.');
    return;
  }

  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: true,
    type: ['image/*'],
  });

  if (result.canceled || !result.assets?.length) return;

  const assets: ServicePhotoAsset[] = result.assets.slice(0, remaining).map((asset) => ({
    uri: asset.uri,
    mimeType: asset.mimeType ?? null,
    name: asset.name ?? null,
    size: asset.size ?? null,
  }));

  setUploadingPhotos(true);
  const uploaded = await uploadServicePhotos({ assets, folderId });
  setUploadingPhotos(false);

  if (uploaded.error || !uploaded.data) {
    showAlert('Add Photos', uploaded.error ?? 'Could not upload photos.');
    return;
  }

  setPhotoUrls((existing) =>
    Array.from(new Set([...existing, ...uploaded.data])).slice(0, MAX_SERVICE_PHOTOS),
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: color.background,
    flex: 1,
  },
  screen: {
    backgroundColor: color.background,
    flex: 1,
  },
  header: {
    alignItems: 'center',
    backgroundColor: color.background,
    flexDirection: 'row',
    gap: space.md,
    justifyContent: 'space-between',
    minHeight: 55,
    paddingHorizontal: space.xl,
    zIndex: 1,
  },
  headerIcon: {
    alignItems: 'center',
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  headerTitle: {
    ...typography.sectionTitle,
    color: color.text,
    flex: 1,
  },
  headerAction: {
    ...typography.bodyMedium,
    color: color.verificationBlue,
  },
  content: {
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: space['3xl'],
  },
  group: {
    gap: space.sm,
  },
  twoColumn: {
    flexDirection: 'row',
    gap: space.sm,
  },
  label: {
    ...typography.body,
    color: color.textMuted,
  },
  selectBox: {
    alignItems: 'center',
    borderColor: '#AFAFAF',
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: 46,
    paddingHorizontal: space.md,
    width: '100%',
  },
  selectText: {
    ...typography.body,
    color: color.text,
    flex: 1,
    paddingVertical: space.md,
  },
  placeholderText: {
    color: '#AFAFAF',
  },
  helperText: {
    ...typography.tiny,
    color: color.textMuted,
  },
  smallHelper: {
    ...typography.tiny,
    color: color.textMuted,
  },
  helperStrong: {
    fontFamily: 'Satoshi-Bold',
  },
  tagEmptyBox: {
    alignItems: 'center',
    backgroundColor: color.surfaceAlt,
    borderColor: color.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: space.sm,
    minHeight: 46,
    paddingHorizontal: space.md,
  },
  tagEmptyIcon: {
    alignItems: 'center',
    backgroundColor: color.background,
    borderColor: color.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
  tagEmptyText: {
    ...typography.captionMedium,
    color: color.textSubtle,
    flex: 1,
  },
  classificationCard: {
    alignItems: 'center',
    backgroundColor: color.primarySoft,
    borderRadius: radius.lg,
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  classificationTextGroup: {
    flex: 1,
    gap: 2,
  },
  classificationValue: {
    ...typography.bodyMedium,
    color: color.text,
  },
  classificationProvenance: {
    ...typography.captionMedium,
    color: color.textMuted,
  },
  classificationChange: {
    paddingHorizontal: space.xs,
    paddingVertical: space.xs,
  },
  classificationChangeText: {
    ...typography.captionMedium,
    color: color.verificationBlue,
  },
  sheetContent: {
    gap: space.md,
    paddingBottom: space.lg,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
  sheetTitle: {
    ...typography.sectionTitle,
    color: color.text,
  },
  sheetDescription: {
    ...typography.captionMedium,
    color: color.textMuted,
  },
  sheetInput: {
    ...typography.bodyMedium,
    backgroundColor: color.surfaceAlt,
    borderRadius: radius.lg,
    color: color.text,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  sheetNotice: {
    alignItems: 'flex-start',
    backgroundColor: color.surfaceAlt,
    borderRadius: radius.lg,
    flexDirection: 'row',
    gap: space.sm,
    padding: space.md,
  },
  sheetNoticeText: {
    ...typography.captionMedium,
    color: color.textMuted,
    flex: 1,
  },
  sheetPrimaryAction: {
    alignItems: 'center',
    backgroundColor: color.verificationBlue,
    borderRadius: radius.pill,
    paddingVertical: space.md,
  },
  sheetPrimaryActionText: {
    ...typography.bodyMedium,
    color: color.white,
  },
  sheetSecondaryAction: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: space.xs,
    paddingVertical: space.xs,
  },
  sheetSecondaryActionText: {
    ...typography.bodyMedium,
    color: color.verificationBlue,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  photoCard: {
    borderColor: color.border,
    borderRadius: 24,
    borderWidth: 1,
    gap: space.sm,
    padding: space.md,
    width: '100%',
  },
  photoCardEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 120,
  },
  photoIcon: {
    alignItems: 'center',
    borderColor: color.verificationBlue,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  photoTitle: {
    ...typography.sectionTitle,
    color: color.text,
  },
  photoStrip: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: space.sm,
    paddingVertical: space.xs,
  },
  photoTile: {
    height: 84,
    position: 'relative',
    width: 84,
  },
  photoThumb: {
    backgroundColor: color.cardTint,
    borderColor: color.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    height: '100%',
    overflow: 'hidden',
    width: '100%',
  },
  photoRemoveButton: {
    alignItems: 'center',
    backgroundColor: color.text,
    borderColor: color.white,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 24,
    justifyContent: 'center',
    position: 'absolute',
    right: -6,
    top: -6,
    width: 24,
  },
  photoAddTile: {
    alignItems: 'center',
    backgroundColor: color.primarySoft,
    borderColor: color.primary,
    borderRadius: radius.sm,
    borderWidth: 1,
    height: 84,
    justifyContent: 'center',
    width: 84,
  },
  photoAddText: {
    ...typography.captionMedium,
    color: color.primary,
    fontFamily: 'Satoshi-Bold',
    marginTop: space.xs,
  },
  photoCountText: {
    ...typography.caption,
    color: color.textMuted,
    paddingHorizontal: space.xs,
    textAlign: 'center',
  },
  chip: {
    alignItems: 'center',
    borderColor: color.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 32,
    minWidth: 81,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  chipActive: {
    backgroundColor: color.cardTint,
    borderColor: color.primary,
  },
  chipText: {
    ...typography.captionMedium,
    color: color.textMuted,
    textAlign: 'center',
  },
  chipTextActive: {
    color: color.primary,
    fontFamily: 'Satoshi-Bold',
  },
  moreChip: {
    backgroundColor: color.primarySoft,
    borderColor: color.primary,
  },
  moreChipText: {
    color: color.primary,
  },
  input: {
    ...typography.body,
    backgroundColor: color.background,
    borderColor: '#AFAFAF',
    borderRadius: radius.md,
    borderWidth: 1,
    color: color.text,
    minHeight: 46,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  compactInput: {
    minWidth: 0,
  },
  multiline: {
    minHeight: 123,
    textAlignVertical: 'top',
  },
  shortMultiline: {
    minHeight: 72,
  },
  inputErrorBorder: {
    borderColor: color.danger,
  },
  errorText: {
    ...typography.caption,
    color: color.danger,
    marginTop: space.xs,
  },
  sectionBand: {
    borderTopColor: color.border,
    borderTopWidth: 1,
    gap: space.sm,
    marginHorizontal: -space.xl,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
  },
  sectionHeader: {
    gap: space['2xs'],
    marginBottom: space.xs,
  },
  sectionHelper: {
    ...typography.caption,
    color: color.textMuted,
  },
  rowBetween: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: space.md,
    justifyContent: 'space-between',
  },
  flex: {
    flex: 1,
  },
  sectionTitle: {
    ...typography.bodyMedium,
    color: color.text,
  },
  moreOptionsButton: {
    alignItems: 'center',
    borderColor: color.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: space.md,
    justifyContent: 'space-between',
    minHeight: 54,
    padding: space.md,
  },
  moreOptionsContent: {
    gap: space.md,
  },
  moreOptionsTitle: {
    ...typography.bodyMedium,
    color: color.text,
  },
  optionsGroup: {
    gap: space.md,
  },
  optionsTitle: {
    ...typography.bodyMedium,
    color: color.text,
  },
  editLink: {
    ...typography.bodyMedium,
    color: color.primary,
  },
  locationText: {
    ...typography.bodyMedium,
    color: color.text,
  },
  toggleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: space.md,
    justifyContent: 'space-between',
    minHeight: 44,
  },
  toggleCopy: {
    flex: 1,
    gap: space['2xs'],
  },
  toggleTitle: {
    ...typography.bodyMedium,
    color: color.text,
  },
  toggleDescription: {
    ...typography.caption,
    color: color.text,
  },
  toggleTrack: {
    backgroundColor: '#A1A1AA',
    borderRadius: radius.pill,
    height: 24,
    justifyContent: 'center',
    padding: 4,
    width: 40,
  },
  toggleTrackOn: {
    backgroundColor: color.verificationBlue,
  },
  toggleKnob: {
    backgroundColor: color.background,
    borderRadius: radius.pill,
    height: 16,
    width: 16,
  },
  toggleKnobOn: {
    alignSelf: 'flex-end',
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: color.background,
    borderColor: color.border,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingVertical: space.md,
  },
  secondaryButtonText: {
    ...typography.button,
    color: color.text,
  },
  pressed: {
    opacity: 0.72,
  },
  disabled: {
    opacity: 0.6,
  },
  userRowSkeleton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: space.md,
  },
  userCopySkeleton: {
    flex: 1,
    gap: space['2xs'],
  },
  loadingWrap: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  loadingText: {
    ...typography.body,
    color: color.textMuted,
  },
});
