import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  DocumentData,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  startAfter,
  where,
} from 'firebase/firestore';
import { User as FirebaseUser } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  EyeOff,
  Flag,
  Lock,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Star,
  UserCheck,
} from 'lucide-react';
import { db, toUserFriendlyError } from '../firebase';
import {
  CompanyReview,
  EntityRatingSummary,
  MozUser,
  ProfessionalReview,
  ProfessionalReviewStatus,
  ReviewTargetEntityType,
  VALIDATION_LIMITS,
} from '../types/mozfacil';
import {
  adminModerateEntityReview,
  submitCompanyReview,
  submitProfessionalReview,
} from '../services/mozfacilService';
import {
  computeEntityRatingSummary,
} from '../utils/referralValidation';

export interface EntityRatingAndReviewsProps {
  targetEntityType: ReviewTargetEntityType;
  targetEntityId: string;
  targetEntityName: string;
  targetOwnerId: string;
  firebaseUser: FirebaseUser | null;
  mozUser: MozUser | null;
  isAdmin?: boolean;
  /** Required for 'professional' | 'employee' reviews: whether the viewer has a confirmed consultation receipt */
  hasVerifiedConsultation?: boolean;
  /** Optional externally subscribed reviews array (if parent already subscribes) */
  externalReviews?: ReadonlyArray<ProfessionalReview | CompanyReview>;
  /** Optional loading state from parent subscription */
  externalLoading?: boolean;
  /** Highlight the review card when opened via ?avaliar= or ?avaliar_empresa= link */
  highlightReviewSection?: boolean;
  /** Callback when user needs to sign in */
  onRequestLogin?: () => void;
  /** Callback when user needs to complete Utente registration */
  onNavigateUtenteRegistration?: () => void;
  /** Callback to notify parent header of real-time rating summary updates */
  onSummaryChange?: (summary: EntityRatingSummary) => void;
}

export const EntityRatingAndReviews: React.FC<EntityRatingAndReviewsProps> = ({
  targetEntityType,
  targetEntityId,
  targetEntityName,
  targetOwnerId,
  firebaseUser,
  mozUser,
  isAdmin = false,
  hasVerifiedConsultation = false,
  externalReviews,
  externalLoading,
  highlightReviewSection = false,
  onRequestLogin,
  onNavigateUtenteRegistration,
  onSummaryChange,
}) => {
  const [internalReviews, setInternalReviews] = useState<
    Array<ProfessionalReview | CompanyReview>
  >([]);
  const [internalLoading, setInternalLoading] = useState<boolean>(
    externalReviews === undefined
  );
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);

  // Submission form state
  const [selectedRating, setSelectedRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [commentText, setCommentText] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // Admin moderation state
  const [moderatingReviewId, setModeratingReviewId] = useState<string | null>(null);
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [moderationSuccess, setModerationSuccess] = useState<string | null>(null);

  const REVIEWS_PAGE_SIZE = 10;
  const [lastReviewDoc, setLastReviewDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreReviews, setHasMoreReviews] = useState<boolean>(false);
  const [loadingMoreReviews, setLoadingMoreReviews] = useState<boolean>(false);

  const fetchReviewsPage = useCallback(
    async (cursorDoc: QueryDocumentSnapshot<DocumentData> | null = null) => {
      if (externalReviews !== undefined) {
        setInternalLoading(false);
        return;
      }

      const cleanId = (targetEntityId ?? '').trim();
      if (!cleanId) {
        setInternalReviews([]);
        setLastReviewDoc(null);
        setHasMoreReviews(false);
        setInternalLoading(false);
        return;
      }

      if (cursorDoc) {
        setLoadingMoreReviews(true);
      } else {
        setInternalLoading(true);
      }
      setSubscriptionError(null);

      const isCompany = targetEntityType === 'company';
      const collectionName = isCompany ? 'company_reviews' : 'professional_reviews';
      const filterField = isCompany ? 'targetCompanyId' : 'targetProfessionalId';

      try {
        const constraints = [
          where(filterField, '==', cleanId),
          where('status', '==', 'published'),
          orderBy('createdAt', 'desc'),
          ...(cursorDoc ? [startAfter(cursorDoc)] : []),
          limit(REVIEWS_PAGE_SIZE),
        ];
        const snap = await getDocs(query(collection(db, collectionName), ...constraints));
        const pageItems = snap.docs.map(
          (d) => d.data() as ProfessionalReview | CompanyReview
        );
        const lastVisible =
          snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
        setHasMoreReviews(snap.docs.length === REVIEWS_PAGE_SIZE);
        setLastReviewDoc(lastVisible);

        if (cursorDoc) {
          setInternalReviews((prev) => {
            const seen = new Set(prev.map((item) => item.id));
            return [...prev, ...pageItems.filter((item) => !seen.has(item.id))];
          });
        } else {
          setInternalReviews(pageItems);
        }
      } catch (err) {
        console.error(`Erro ao carregar ${collectionName}:`, err);
        setSubscriptionError(
          'Não foi possível carregar as avaliações neste momento.'
        );
      } finally {
        setInternalLoading(false);
        setLoadingMoreReviews(false);
      }
    },
    [externalReviews, targetEntityId, targetEntityType]
  );

  // Load initial bounded page when externalReviews is not provided
  useEffect(() => {
    void fetchReviewsPage(null);
  }, [fetchReviewsPage]);

  const allReviews = useMemo(() => {
    const source =
      externalReviews !== undefined ? externalReviews : internalReviews;
    return [...source].sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
  }, [externalReviews, internalReviews]);

  const isLoading =
    externalLoading !== undefined ? externalLoading : internalLoading;

  // Compute aggregate strictly from valid published records for this entity
  const ratingSummary = useMemo(
    () =>
      computeEntityRatingSummary(
        allReviews,
        targetEntityType,
        targetEntityId
      ),
    [allReviews, targetEntityType, targetEntityId]
  );

  const lastEmittedSummaryKeyRef = useRef<string>('');
  useEffect(() => {
    if (!onSummaryChange) return;
    const summaryKey = JSON.stringify(ratingSummary);
    if (lastEmittedSummaryKeyRef.current === summaryKey) return;
    lastEmittedSummaryKeyRef.current = summaryKey;
    onSummaryChange(ratingSummary);
  }, [onSummaryChange, ratingSummary]);

  const publishedReviews = useMemo(
    () =>
      allReviews.filter(
        (r) => r.status === 'published' && r.isCompetenceProof === false
      ),
    [allReviews]
  );

  const visibleReviewsForViewer = useMemo(() => {
    if (isAdmin) return allReviews;
    return publishedReviews;
  }, [allReviews, isAdmin, publishedReviews]);

  const existingUserReview = useMemo(() => {
    if (!firebaseUser) return null;
    return (
      allReviews.find((r) => r.reviewerUserId === firebaseUser.uid) || null
    );
  }, [allReviews, firebaseUser]);

  const isOwner = Boolean(
    firebaseUser && targetOwnerId && firebaseUser.uid === targetOwnerId
  );
  const isRegisteredUtente = Boolean(mozUser && mozUser.termsAccepted === true);

  const isCompanyEntity = targetEntityType === 'company';
  const entityLabelSingular =
    targetEntityType === 'company'
      ? 'empresa / instituição'
      : targetEntityType === 'employee'
      ? 'colaborador / profissional'
      : 'profissional';

  const canSubmitReview = useMemo(() => {
    if (!firebaseUser) return false;
    if (isOwner) return false;
    if (existingUserReview) return false;
    if (isCompanyEntity) {
      return isRegisteredUtente;
    }
    return hasVerifiedConsultation;
  }, [
    existingUserReview,
    firebaseUser,
    hasVerifiedConsultation,
    isCompanyEntity,
    isOwner,
    isRegisteredUtente,
  ]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !canSubmitReview) return;

    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const reviewerDisplayName =
        mozUser?.displayName || firebaseUser.displayName || 'Utente MozFácil';

      if (isCompanyEntity) {
        await submitCompanyReview({
          reviewerUserId: firebaseUser.uid,
          reviewerDisplayName,
          targetCompanyId: targetEntityId,
          rating: selectedRating,
          comment: commentText,
        });
      } else {
        await submitProfessionalReview({
          reviewerUserId: firebaseUser.uid,
          reviewerDisplayName,
          targetProfessionalId: targetEntityId,
          targetEntityType:
            targetEntityType === 'employee' ? 'employee' : 'professional',
          rating: selectedRating,
          comment: commentText,
        });
      }

      setCommentText('');
      setSubmitSuccess(
        'A sua avaliação foi registada e publicada com sucesso!'
      );
      if (externalReviews === undefined) {
        void fetchReviewsPage(null);
      }
    } catch (err) {
      setSubmitError(
        toUserFriendlyError(err, 'Erro ao submeter avaliação. Tente novamente.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminModerate = async (
    reviewId: string,
    targetStatus: ProfessionalReviewStatus
  ) => {
    if (!firebaseUser || !isAdmin) return;
    setModeratingReviewId(reviewId);
    setModerationError(null);
    setModerationSuccess(null);

    try {
      await adminModerateEntityReview({
        adminId: firebaseUser.uid,
        adminName:
          mozUser?.displayName || firebaseUser.displayName || 'Administrador',
        targetEntityType,
        reviewId,
        targetStatus,
      });
      setModerationSuccess(
        `Estado da avaliação atualizado para "${
          targetStatus === 'published'
            ? 'Publicada'
            : targetStatus === 'flagged'
            ? 'Sinalizada'
            : 'Removida'
        }".`
      );
      if (externalReviews === undefined) {
        void fetchReviewsPage(null);
      }
    } catch (err) {
      setModerationError(
        toUserFriendlyError(err, 'Não foi possível moderar a avaliação.')
      );
    } finally {
      setModeratingReviewId(null);
    }
  };

  const activeStarDisplay = hoverRating !== null ? hoverRating : selectedRating;

  const starLabels: Record<number, string> = {
    1: '1 — Muito insatisfeito',
    2: '2 — Insatisfeito',
    3: '3 — Razoável',
    4: '4 — Bom atendimento',
    5: '5 — Excelente atendimento',
  };

  return (
    <div
      id={`avaliacoes-${targetEntityType}-${targetEntityId}`}
      className={`bg-white rounded-2xl border shadow-sm p-5 sm:p-6 transition-all ${
        highlightReviewSection
          ? 'border-amber-400 ring-2 ring-amber-200'
          : 'border-stone-200'
      }`}
    >
      {/* Header & Aggregate Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-100">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
              {isCompanyEntity
                ? 'Avaliações de Atendimento da Empresa'
                : 'Avaliações de Experiência de Atendimento'}
            </h3>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-stone-100 text-stone-700 border border-stone-200">
              {targetEntityType === 'company'
                ? 'Perfil Empresarial'
                : targetEntityType === 'employee'
                ? 'Perfil de Colaborador'
                : 'Perfil Profissional'}
            </span>
          </div>
          <p className="text-xs text-stone-600 mt-1">
            Classificações reais atribuídas por utentes registados a{' '}
            <span className="font-semibold text-stone-800">
              {targetEntityName}
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-3 bg-stone-50 border border-stone-200/80 rounded-xl px-3.5 py-2.5 self-start sm:self-auto">
          {ratingSummary.validReviewsCount > 0 &&
          ratingSummary.formattedAverage ? (
            <>
              <div className="text-right">
                <div className="flex items-center gap-1.5">
                  <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
                  <span className="text-xl font-black text-stone-900 tabular-nums">
                    {ratingSummary.formattedAverage}
                  </span>
                  <span className="text-xs font-semibold text-stone-500">
                    / 5
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-stone-600 tabular-nums">
                  {ratingSummary.validReviewsCount}{' '}
                  {ratingSummary.validReviewsCount === 1
                    ? 'avaliação válida'
                    : 'avaliações válidas'}
                </p>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
              <Star className="w-4 h-4 text-stone-300" />
              <span>Sem avaliações publicadas</span>
            </div>
          )}
        </div>
      </div>

      {/* Star Breakdown Distribution when valid reviews exist */}
      {ratingSummary.validReviewsCount > 0 && (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-5 gap-2 bg-stone-50/70 border border-stone-200/70 rounded-xl p-3">
          {([5, 4, 3, 2, 1] as const).map((star) => {
            const count = ratingSummary.starCounts[star] || 0;
            const pct =
              ratingSummary.validReviewsCount > 0
                ? Math.round((count / ratingSummary.validReviewsCount) * 100)
                : 0;
            return (
              <div
                key={star}
                className="flex items-center gap-2 text-xs text-stone-700"
              >
                <span className="font-bold w-8 flex items-center gap-0.5 tabular-nums">
                  {star}
                  <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                </span>
                <div className="flex-1 h-2 bg-stone-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-[11px] text-stone-500 font-semibold w-7 text-right tabular-nums">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Explicit Legal & Domain Interpretation Notice */}
      <div className="mt-4 bg-stone-50 border border-stone-200 rounded-xl p-3 text-[11px] text-stone-600 leading-relaxed flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-stone-800">
            Nota de interpretação e separação de entidades:
          </span>{' '}
          As estrelas e comentários refletem exclusivamente a opinião subjetiva
          de utentes sobre o atendimento ({' '}
          <code className="text-[10px] bg-stone-200/70 px-1 py-0.5 rounded">
            isCompetenceProof: false
          </code>
          ) e <strong>não certificam</strong> competência técnica, habilitação
          profissional, registo legal ou legitimidade comercial. As avaliações
          de empresas e de profissionais/funcionários são estritamente
          independentes.
        </div>
      </div>

      {/* Feedback banners */}
      {submitError && (
        <div
          role="alert"
          className="mt-4 bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      {submitSuccess && (
        <div
          role="status"
          className="mt-4 bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{submitSuccess}</span>
        </div>
      )}

      {moderationError && (
        <div
          role="alert"
          className="mt-4 bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{moderationError}</span>
        </div>
      )}

      {moderationSuccess && (
        <div
          role="status"
          className="mt-4 bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{moderationSuccess}</span>
        </div>
      )}

      {/* Submission / Eligibility Section */}
      <div className="mt-4">
        {canSubmitReview ? (
          <form
            onSubmit={handleReviewSubmit}
            className="bg-amber-50/50 border border-amber-200/80 rounded-xl p-4 space-y-3.5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-xs font-bold text-stone-900">
                Avaliar atendimento de {targetEntityName}
              </p>
              <span className="text-[11px] font-semibold text-amber-900 bg-amber-100/80 px-2.5 py-0.5 rounded-md border border-amber-200">
                {starLabels[activeStarDisplay]}
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-stone-700 mb-1.5">
                Selecione de 1 a 5 estrelas *
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setSelectedRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(null)}
                    aria-label={`Classificar com ${star} estrela${
                      star > 1 ? 's' : ''
                    }`}
                    className={`p-2 rounded-lg border transition-all ${
                      star <= activeStarDisplay
                        ? 'bg-amber-100 border-amber-300 text-amber-600 scale-105'
                        : 'bg-white border-stone-200 text-stone-300 hover:border-stone-300'
                    }`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= activeStarDisplay
                          ? 'fill-amber-500 text-amber-500'
                          : ''
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-stone-700">
                  Comentário escrito
                </label>
                <span className="text-[10px] text-stone-500 tabular-nums">
                  {commentText.length} / {VALIDATION_LIMITS.REVIEW_COMMENT_MAX}
                </span>
              </div>
              <textarea
                value={commentText}
                onChange={(e) =>
                  setCommentText(
                    e.target.value.slice(0, VALIDATION_LIMITS.REVIEW_COMMENT_MAX)
                  )
                }
                rows={3}
                maxLength={VALIDATION_LIMITS.REVIEW_COMMENT_MAX}
                placeholder={`Partilhe de forma construtiva a sua experiência com este ${entityLabelSingular} (máx. ${VALIDATION_LIMITS.REVIEW_COMMENT_MAX} caracteres)...`}
                className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:ring-2 focus:ring-amber-600 outline-none"
              />
            </div>

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white font-bold text-xs transition-all flex items-center gap-2 shadow-sm"
              >
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                {submitting
                  ? 'A publicar avaliação...'
                  : 'Publicar Avaliação'}
              </button>
            </div>
          </form>
        ) : existingUserReview ? (
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-emerald-950">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  Já submeteu a sua avaliação para este {entityLabelSingular}{' '}
                  ({existingUserReview.rating}/5 estrelas).
                </p>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  A política MozFácil permite uma única avaliação verificada por
                  utente para cada perfil, evitando duplicações.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-white border border-emerald-200 text-[11px] font-bold text-emerald-800 self-start sm:self-auto">
              Estado:{' '}
              {existingUserReview.status === 'published'
                ? 'Publicada'
                : existingUserReview.status === 'flagged'
                ? 'Em revisão'
                : 'Removida'}
            </span>
          </div>
        ) : isOwner ? (
          <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 text-xs text-stone-600 flex items-center gap-2">
            <Lock className="w-4 h-4 text-stone-400 shrink-0" />
            <span>
              É o titular/responsável deste perfil. Por motivos de integridade,
              não é permitida a auto-avaliação.
            </span>
          </div>
        ) : !firebaseUser ? (
          <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-stone-700">
            <div className="flex items-start gap-2">
              <UserCheck className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
              <span>
                Inicie sessão na sua conta MozFácil para poder avaliar este{' '}
                {entityLabelSingular}.
              </span>
            </div>
            {onRequestLogin && (
              <button
                type="button"
                onClick={onRequestLogin}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-all self-start sm:self-auto shrink-0"
              >
                Iniciar Sessão
              </button>
            )}
          </div>
        ) : isCompanyEntity && !isRegisteredUtente ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Conclua o seu Cadastro do Utente e aceite os Termos e Condições
                atuais para submeter uma avaliação a esta empresa.
              </span>
            </div>
            {onNavigateUtenteRegistration && (
              <button
                type="button"
                onClick={onNavigateUtenteRegistration}
                className="px-3.5 py-1.5 rounded-lg bg-amber-800 hover:bg-amber-900 text-white font-bold text-xs transition-all self-start sm:self-auto shrink-0"
              >
                Concluir Cadastro
              </button>
            )}
          </div>
        ) : (
          <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 text-xs text-stone-600 flex items-start gap-2">
            <Lock className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
            <span>
              Para garantir a autenticidade das classificações, apenas utentes
              com consulta direta confirmada para este {entityLabelSingular}{' '}
              podem submeter uma avaliação.
            </span>
          </div>
        )}
      </div>

      {/* Reviews List (Loading / Error / Empty / Populated) */}
      <div className="mt-5">
        {isLoading ? (
          <div className="py-6 text-center text-xs text-stone-500 animate-pulse">
            A carregar avaliações verificadas...
          </div>
        ) : subscriptionError ? (
          <div className="py-4 px-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{subscriptionError}</span>
          </div>
        ) : visibleReviewsForViewer.length === 0 ? (
          <div className="py-6 px-4 bg-stone-50/60 border border-dashed border-stone-200 rounded-xl text-center">
            <MessageSquare className="w-6 h-6 text-stone-300 mx-auto mb-1.5" />
            <p className="text-xs font-semibold text-stone-700">
              Ainda não existem avaliações publicadas para {targetEntityName}.
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              As médias e contagens são calculadas apenas a partir de registos
              reais verificados.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleReviewsForViewer.map((rev) => {
              const createdDateStr = rev.createdAt?.toDate
                ? rev.createdAt.toDate().toLocaleDateString('pt-MZ', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                : '';

              return (
                <div
                  key={rev.id}
                  className={`p-3.5 rounded-xl border transition-all ${
                    rev.status === 'published'
                      ? 'bg-stone-50/80 border-stone-200/80'
                      : rev.status === 'flagged'
                      ? 'bg-amber-50/60 border-amber-300'
                      : 'bg-red-50/50 border-red-200 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-stone-900">
                        {rev.reviewerDisplayName}
                      </span>
                      {createdDateStr && (
                        <span className="text-[11px] text-stone-400">
                          • {createdDateStr}
                        </span>
                      )}
                      {rev.status !== 'published' && (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            rev.status === 'flagged'
                              ? 'bg-amber-200 text-amber-900'
                              : 'bg-red-200 text-red-900'
                          }`}
                        >
                          {rev.status === 'flagged'
                            ? 'Sinalizada (Oculta da média)'
                            : 'Removida (Oculta da média)'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= rev.rating
                              ? 'text-amber-500 fill-amber-500'
                              : 'text-stone-300'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {rev.comment ? (
                    <p className="text-xs text-stone-700 mt-1.5 leading-relaxed whitespace-pre-line">
                      {rev.comment}
                    </p>
                  ) : (
                    <p className="text-[11px] italic text-stone-400 mt-1">
                      Avaliação por estrelas sem comentário escrito.
                    </p>
                  )}

                  {/* Admin Moderation Controls */}
                  {isAdmin && (
                    <div className="mt-2.5 pt-2 border-t border-stone-200/70 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold text-stone-500 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-stone-400" />
                        Moderação Admin • ID: {rev.id}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {rev.status !== 'published' && (
                          <button
                            type="button"
                            disabled={moderatingReviewId === rev.id}
                            onClick={() =>
                              handleAdminModerate(rev.id, 'published')
                            }
                            className="px-2.5 py-1 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[11px] font-bold flex items-center gap-1 transition-all"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Publicar
                          </button>
                        )}
                        {rev.status !== 'flagged' && (
                          <button
                            type="button"
                            disabled={moderatingReviewId === rev.id}
                            onClick={() =>
                              handleAdminModerate(rev.id, 'flagged')
                            }
                            className="px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold flex items-center gap-1 transition-all"
                          >
                            <Flag className="w-3 h-3" />
                            Sinalizar
                          </button>
                        )}
                        {rev.status !== 'removed' && (
                          <button
                            type="button"
                            disabled={moderatingReviewId === rev.id}
                            onClick={() =>
                              handleAdminModerate(rev.id, 'removed')
                            }
                            className="px-2.5 py-1 rounded bg-red-100 hover:bg-red-200 text-red-900 text-[11px] font-bold flex items-center gap-1 transition-all"
                          >
                            <EyeOff className="w-3 h-3" />
                            Remover
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {externalReviews === undefined && hasMoreReviews && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMoreReviews}
                  onClick={() => void fetchReviewsPage(lastReviewDoc)}
                  className="px-4 py-2 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-stone-700 transition-all disabled:opacity-60"
                >
                  {loadingMoreReviews ? 'A carregar...' : 'Carregar mais avaliações'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
