import { useState, useEffect } from 'react';
import {
  Gift,
  Copy,
  Share2,
  Users,
  CheckCircle,
  Clock,
  AlertCircle,
  Wallet,
  Crown,
  Trophy,
  Download,
  Award,
  Coins,
  Send,
  Sparkles,
  Truck,
  Shirt,
  Package,
  Printer,
  X,
  Phone,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

interface Referral {
  id: string;
  referrer_id: string;
  referral_code: string;
  referred_id: string | null;
  referred_email: string | null;
  reward_given?: boolean | null;
  reward_status?: 'pending' | 'given' | null;
  created_at: string;
}

interface LeaderboardEntry {
  rank_num: number;
  code: string;
  display_name: string;
  hall: string;
  is_official_ambassador: boolean;
  confirmed_orders: number;
  tier: string;
}

export default function Referrals() {
  const { user, profile, refreshProfile } = useAuth();
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [buyerDiscount, setBuyerDiscount] = useState(10);
  const [baseCommissionPerOrder, setBaseCommissionPerOrder] = useState(15);
  const [minPayoutAmount, setMinPayoutAmount] = useState(100);
  const [loyaltyRedemptionRatio, setLoyaltyRedemptionRatio] = useState(100);
  const [silverMinOrders, setSilverMinOrders] = useState(15);
  const [silverBoost, setSilverBoost] = useState(5);
  const [goldMinOrders, setGoldMinOrders] = useState(30);
  const [goldBoost, setGoldBoost] = useState(10);
  const [freeAddonMinOrders, setFreeAddonMinOrders] = useState(3);
  const [freeDeliveryMinOrders, setFreeDeliveryMinOrders] = useState(5);
  const [enableStoreCredit, setEnableStoreCredit] = useState(true);
  const [enableFreeAddon, setEnableFreeAddon] = useState(true);
  const [enableVipFreeDelivery, setEnableVipFreeDelivery] = useState(true);
  const [enableLeaderboard, setEnableLeaderboard] = useState(true);
  const [confirmedReferralOrders, setConfirmedReferralOrders] = useState(0);
  const [commissionPaid, setCommissionPaid] = useState(0);
  const [storeCreditConverted, setStoreCreditConverted] = useState(0);
  const [isOfficialAmbassador, setIsOfficialAmbassador] = useState(false);
  const [ambassadorHall, setAmbassadorHall] = useState('');
  const [momoPhone, setMomoPhone] = useState('');
  const [payoutRequested, setPayoutRequested] = useState(false);
  const [payoutRequestedAt, setPayoutRequestedAt] = useState<string | null>(null);
  const [claimedMilestones, setClaimedMilestones] = useState<string[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [convertingCredit, setConvertingCredit] = useState(false);
  const [downloadingFlyer, setDownloadingFlyer] = useState(false);
  const [showCertificateModal, setShowCertificateModal] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (user) {
      loadReferrals();
    }
  }, [user]);

  const loadReferrals = async () => {
    try {
      const [refRes, settingsRes, leaderboardRes] = await Promise.all([
        supabase
          .from('referrals')
          .select('*')
          .eq('referrer_id', user?.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('system_settings')
          .select('*')
          .eq('id', 1)
          .maybeSingle(),
        supabase.rpc('get_campus_ambassador_leaderboard'),
      ]);

      if (refRes.error) throw refRes.error;
      const data = refRes.data || [];
      setReferrals(data);

      if (!leaderboardRes.error && leaderboardRes.data) {
        setLeaderboard(leaderboardRes.data);
      }

      if (settingsRes.data) {
        if (settingsRes.data.referral_buyer_discount != null) {
          setBuyerDiscount(Number(settingsRes.data.referral_buyer_discount));
        }
        if (settingsRes.data.referral_commission_per_order != null) {
          setBaseCommissionPerOrder(Number(settingsRes.data.referral_commission_per_order));
        }
        if (settingsRes.data.referral_min_payout_amount != null) {
          setMinPayoutAmount(Number(settingsRes.data.referral_min_payout_amount));
        }
        if (settingsRes.data.loyalty_redemption_ratio != null) {
          setLoyaltyRedemptionRatio(Number(settingsRes.data.loyalty_redemption_ratio) || 100);
        }
        if (settingsRes.data.referral_silver_min_orders != null) {
          setSilverMinOrders(Number(settingsRes.data.referral_silver_min_orders));
        }
        if (settingsRes.data.referral_silver_boost != null) {
          setSilverBoost(Number(settingsRes.data.referral_silver_boost));
        }
        if (settingsRes.data.referral_gold_min_orders != null) {
          setGoldMinOrders(Number(settingsRes.data.referral_gold_min_orders));
        }
        if (settingsRes.data.referral_gold_boost != null) {
          setGoldBoost(Number(settingsRes.data.referral_gold_boost));
        }
        if (settingsRes.data.referral_free_addon_min_orders != null) {
          setFreeAddonMinOrders(Number(settingsRes.data.referral_free_addon_min_orders));
        }
        if (settingsRes.data.referral_free_delivery_min_orders != null) {
          setFreeDeliveryMinOrders(Number(settingsRes.data.referral_free_delivery_min_orders));
        }
        if (settingsRes.data.referral_enable_store_credit != null) {
          setEnableStoreCredit(Boolean(settingsRes.data.referral_enable_store_credit));
        }
        if (settingsRes.data.referral_enable_free_addon != null) {
          setEnableFreeAddon(Boolean(settingsRes.data.referral_enable_free_addon));
        }
        if (settingsRes.data.referral_enable_vip_free_delivery != null) {
          setEnableVipFreeDelivery(Boolean(settingsRes.data.referral_enable_vip_free_delivery));
        }
        if (settingsRes.data.referral_enable_leaderboard != null) {
          setEnableLeaderboard(Boolean(settingsRes.data.referral_enable_leaderboard));
        }
      }

      setMomoPhone(profile?.phone || '');

      const activeCode =
        (profile && (profile as any).referral_code) ||
        (data.length > 0 ? data[0].referral_code : null);

      if (activeCode) {
        setReferralCode(activeCode);
        const [promoRes, ordersCountRes, guestCountRes] = await Promise.all([
          supabase
            .from('promo_codes')
            .select(
              'discount_value, commission_per_order, commission_paid, is_official_ambassador, ambassador_hall, ambassador_phone, ambassador_name, payout_requested, payout_requested_at, store_credit_converted, claimed_milestones, description'
            )
            .eq('code', activeCode.toUpperCase())
            .maybeSingle(),
          supabase
            .from('orders')
            .select('id', { count: 'exact', head: true })
            .eq('promo_code', activeCode.toUpperCase())
            .not('status', 'in', '("pending","cancelled")'),
          supabase
            .from('guest_orders')
            .select('id', { count: 'exact', head: true })
            .eq('promo_code', activeCode.toUpperCase())
            .not('status', 'in', '("pending","cancelled")'),
        ]);

        if (promoRes.data) {
          if (promoRes.data.discount_value != null) setBuyerDiscount(Number(promoRes.data.discount_value));
          if (promoRes.data.commission_per_order != null) setBaseCommissionPerOrder(Number(promoRes.data.commission_per_order));
          if (promoRes.data.commission_paid != null) setCommissionPaid(Number(promoRes.data.commission_paid));
          if (promoRes.data.store_credit_converted != null) setStoreCreditConverted(Number(promoRes.data.store_credit_converted));
          setIsOfficialAmbassador(
            Boolean(promoRes.data.is_official_ambassador) ||
              String(promoRes.data.description || '').toLowerCase().startsWith('campus ambassador')
          );
          setAmbassadorHall(promoRes.data.ambassador_hall || '');
          setMomoPhone(promoRes.data.ambassador_phone || profile?.phone || '');
          setPayoutRequested(Boolean(promoRes.data.payout_requested));
          setPayoutRequestedAt(promoRes.data.payout_requested_at || null);
          if (Array.isArray(promoRes.data.claimed_milestones)) {
            setClaimedMilestones(promoRes.data.claimed_milestones);
          }
        }

        const totalPaidOrders = (ordersCountRes.count || 0) + (guestCountRes.count || 0);
        setConfirmedReferralOrders(totalPaidOrders);
      }
    } catch (error) {
      console.error('Error loading referrals:', error);
    } finally {
      setLoading(false);
    }
  };

  // Tier Engine driven by Admin settings
  const currentTier =
    goldMinOrders > 0 && confirmedReferralOrders >= goldMinOrders
      ? {
          name: 'Gold Ambassador',
          short: 'Gold',
          boost: goldBoost,
          nextOrders: null,
          nextTierName: null,
          badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
          gradientClass: 'from-amber-500/20 via-yellow-500/10 to-slate-900/80 border-amber-500/40',
        }
      : silverMinOrders > 0 && confirmedReferralOrders >= silverMinOrders
      ? {
          name: 'Silver Ambassador',
          short: 'Silver',
          boost: silverBoost,
          nextOrders: goldMinOrders,
          nextTierName: `Gold (+GH₵ ${goldBoost}/order + Free Monthly Starter Bundle)`,
          badgeClass: 'bg-slate-300/20 text-slate-200 border-slate-300/40',
          gradientClass: 'from-slate-400/20 via-blue-500/10 to-slate-900/80 border-slate-400/30',
        }
      : {
          name: isOfficialAmbassador ? 'Bronze Campus Ambassador' : 'Bronze Student Referrer',
          short: 'Bronze',
          boost: 0,
          nextOrders: silverMinOrders,
          nextTierName: `Silver (+GH₵ ${silverBoost}/order boost + Free Priority Delivery)`,
          badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
          gradientClass: 'from-blue-600/15 via-emerald-500/10 to-slate-900/80 border-blue-500/30',
        };

  const effectiveCommissionPerOrder = baseCommissionPerOrder > 0 ? baseCommissionPerOrder + currentTier.boost : 0;
  const totalEarned = confirmedReferralOrders * effectiveCommissionPerOrder;
  const unpaidOwed = Math.max(0, totalEarned - commissionPaid);
  const progressPct = minPayoutAmount > 0 ? Math.min(100, (unpaidOwed / minPayoutAmount) * 100) : 100;
  const remainingAmount = Math.max(0, minPayoutAmount - unpaidOwed);
  const isEligibleForMomo = unpaidOwed >= minPayoutAmount && unpaidOwed > 0;

  const generateRandomCode = (): string => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  };

  const handleGenerateCode = async () => {
    if (!user) return;
    setGenerating(true);
    setFeedbackMsg(null);
    try {
      const newCode = generateRandomCode();

      const { error: rpcErr } = await supabase.rpc('generate_student_referral_code', {
        p_code: newCode,
      });

      if (rpcErr) {
        const [{ error: refErr }] = await Promise.all([
          supabase.from('referrals').insert({
            referrer_id: user.id,
            referral_code: newCode,
          }),
          supabase
            .from('profiles')
            .update({ referral_code: newCode })
            .eq('id', user.id),
        ]);
        if (refErr) throw refErr;
      }

      setReferralCode(newCode);
      await refreshProfile();
      await loadReferrals();
      setFeedbackMsg({ type: 'success', text: `Your referral code ${newCode} is now active!` });
    } catch (error: any) {
      console.error('Error generating referral code:', error);
      setFeedbackMsg({ type: 'error', text: error.message || 'Failed to generate referral code' });
    } finally {
      setGenerating(false);
    }
  };

  const handleRequestMomoPayout = async () => {
    if (!momoPhone.trim() || momoPhone.trim().length < 9) {
      setFeedbackMsg({ type: 'error', text: 'Please enter a valid Mobile Money phone number first.' });
      return;
    }

    setRequestingPayout(true);
    setFeedbackMsg(null);
    try {
      const { error: rpcErr } = await supabase.rpc('request_referral_payout', {
        p_momo_phone: momoPhone.trim(),
      });

      if (rpcErr) throw rpcErr;

      setPayoutRequested(true);
      setPayoutRequestedAt(new Date().toISOString());
      setFeedbackMsg({
        type: 'success',
        text: `MoMo payout request for GH₵ ${unpaidOwed.toFixed(2)} sent to Admin (${momoPhone.trim()})!`,
      });
      await loadReferrals();
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err.message || 'Failed to request MoMo payout' });
    } finally {
      setRequestingPayout(false);
    }
  };

  const handleConvertStoreCredit = async () => {
    if (unpaidOwed <= 0) return;

    setConvertingCredit(true);
    setFeedbackMsg(null);
    try {
      const { data, error: rpcErr } = await supabase.rpc('convert_commission_to_store_credit', {
        p_amount: unpaidOwed,
      });

      if (rpcErr) throw rpcErr;

      const ptsAdded = data?.points_added || Math.round(unpaidOwed * loyaltyRedemptionRatio);
      setFeedbackMsg({
        type: 'success',
        text: `Converted GH₵ ${unpaidOwed.toFixed(2)} into ${ptsAdded.toLocaleString()} Loyalty Points! You can redeem this discount immediately at Checkout.`,
      });
      await loadReferrals();
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err.message || 'Failed to convert commission to store credit' });
    } finally {
      setConvertingCredit(false);
    }
  };

  const handleCopyCode = async () => {
    if (referralCode) {
      try {
        await navigator.clipboard.writeText(referralCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (error) {
        console.error('Error copying to clipboard:', error);
      }
    }
  };

  const handleCopyLink = async () => {
    if (referralCode) {
      try {
        const referralUrl = `${window.location.origin}/register?ref=${referralCode}`;
        await navigator.clipboard.writeText(referralUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (error) {
        console.error('Error copying to clipboard:', error);
      }
    }
  };

  const handleShareWhatsApp = () => {
    if (!referralCode) return;
    const shareUrl = `${window.location.origin}/register?ref=${referralCode}`;
    const text = `🍱 *Restock your hostel kitchen without market stress!* 🚚\n\nOrder your student Food Bundle and get *GH₵ ${buyerDiscount.toFixed(0)} OFF* your order when you use my promo code *${referralCode}* at checkout (or sign up with my link below):\n\n👉 ${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadWhatsAppFlyer = () => {
    if (!referralCode) return;
    setDownloadingFlyer(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background dark emerald/navy gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1920);
      bgGrad.addColorStop(0, '#0f172a');
      bgGrad.addColorStop(0.5, '#064e3b');
      bgGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1080, 1920);

      // Decorative glow circles
      ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
      ctx.beginPath();
      ctx.arc(920, 260, 360, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
      ctx.beginPath();
      ctx.arc(160, 1650, 380, 0, Math.PI * 2);
      ctx.fill();

      // Top Brand Pill
      ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(290, 140, 500, 74, 37);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🍱 FOOD BUNDLE CAMPUS DELIVERY', 540, 188);

      // Main Headline
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 78px sans-serif';
      ctx.fillText('RESTOCK YOUR', 540, 360);
      ctx.fillText('HOSTEL KITCHEN', 540, 455);

      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 42px sans-serif';
      ctx.fillText('Direct Hostel Doorstep Delivery • Zero Market Stress', 540, 535);

      // Discount Feature Box
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(110, 640, 860, 640, 44);
      ctx.fill();
      ctx.stroke();

      // Gold Discount Badge
      ctx.fillStyle = '#f59e0b';
      ctx.font = '900 96px sans-serif';
      ctx.fillText(`GET GH₵ ${buyerDiscount.toFixed(0)} OFF`, 540, 790);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 36px sans-serif';
      ctx.fillText('USE MY VIP CAMPUS PROMO CODE AT CHECKOUT:', 540, 875);

      // Code Box inside Card
      ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(200, 935, 680, 175, 28);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 96px monospace';
      ctx.fillText(referralCode.toUpperCase(), 540, 1055);

      const repDisplay = profile?.full_name || 'Verified Campus Rep';
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText(
        `Shared by ${repDisplay}${ambassadorHall ? ` • ${ambassadorHall}` : ''}`,
        540,
        1205
      );

      // Bundle Highlights
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 38px sans-serif';
      ctx.fillText('✓ Rice, Oil, Indomie, Gari, Milo, Sugar, Sardine & More', 540, 1410);
      ctx.fillText('✓ Works on Student & Parent/Guest Checkout', 540, 1480);
      ctx.fillText('✓ Fast Mobile Money Checkout & 4-Digit Delivery PIN', 540, 1550);

      // Bottom CTA Bar
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.roundRect(140, 1650, 800, 130, 65);
      ctx.fill();

      ctx.fillStyle = '#062c22';
      ctx.font = '900 44px sans-serif';
      ctx.fillText(`ORDER NOW: ${window.location.host}`, 540, 1730);

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `FoodBundle-WhatsApp-Flyer-${referralCode}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Error generating flyer:', err);
    } finally {
      setDownloadingFlyer(false);
    }
  };

  // Milestones List (configured by Admin settings)
  const milestones = [
    ...(enableFreeAddon
      ? [
          {
            ordersRequired: freeAddonMinOrders,
            key: 'free_addon_3',
            title: 'Free Kitchen Add-on Pack',
            description: 'Automatic free Indomie / Gari / Sugar add-on tagged on your next personal bundle delivery!',
            icon: Package,
            badge: claimedMilestones.includes('free_addon_3') ? 'Claimed on Order' : 'Auto-Applies at Checkout',
          },
        ]
      : []),
    {
      ordersRequired: freeDeliveryMinOrders,
      key: 'momo_unlock_5',
      title: enableVipFreeDelivery ? 'Cash MoMo Payout + VIP Free Delivery' : 'Friday Cash MoMo Payout Unlock',
      description: enableVipFreeDelivery
        ? 'Unlocks Friday MoMo Cash Payouts + Free Delivery on all your personal orders at Checkout!'
        : 'Unlocks Friday MoMo Cash Payout transfers directly to your Mobile Money wallet!',
      icon: Truck,
      badge: enableVipFreeDelivery ? 'Free Delivery Perk' : 'Cash Payout Perk',
    },
    {
      ordersRequired: 10,
      key: 'merch_10',
      title: 'Official Branded Food Bundle Merch',
      description: 'Receive an official branded Food Bundle Campus Rep Polo / T-Shirt & Tote Bag.',
      icon: Shirt,
      badge: 'Campus Rep Merch',
    },
    ...(silverBoost > 0
      ? [
          {
            ordersRequired: silverMinOrders,
            key: 'silver_15',
            title: `Silver Ambassador Tier (+GH₵ ${silverBoost}/Order)`,
            description: `Your commission jumps automatically to GH₵ ${(baseCommissionPerOrder + silverBoost).toFixed(2)} per confirmed order!`,
            icon: Sparkles,
            badge: `+GH₵ ${silverBoost}/Order Boost`,
          },
        ]
      : []),
    ...(goldBoost > 0
      ? [
          {
            ordersRequired: goldMinOrders,
            key: 'gold_30',
            title: `Gold Ambassador Tier (+GH₵ ${goldBoost}/Order)`,
            description: `Commission jumps to GH₵ ${(baseCommissionPerOrder + goldBoost).toFixed(2)}/order + Free Monthly Starter Bundle reward!`,
            icon: Crown,
            badge: `+GH₵ ${goldBoost}/Order + Free Bundle`,
          },
        ]
      : []),
    {
      ordersRequired: 50,
      key: 'certificate_50',
      title: 'Career Certificate & LinkedIn Letter',
      description: 'Official Food Bundle Growth & Marketing Associate Certificate + NSS/Internship recommendation.',
      icon: Award,
      badge: 'CV & LinkedIn Credential',
    },
  ];

  const invitedReferrals = referrals.filter((r) => r.referred_id !== null || r.referred_email !== null);
  const totalReferrals = invitedReferrals.length;
  const successfulReferrals = invitedReferrals.filter((r) => r.referred_id !== null).length;
  const rewardsEarned = invitedReferrals.filter((r) => r.reward_given === true || r.reward_status === 'given').length;

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top Header & Verified Ambassador Status Badge */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-2">
            <span className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-extrabold border ${currentTier.badgeClass}`}>
              <Crown size={14} />
              {currentTier.name}
            </span>
            {isOfficialAmbassador && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <CheckCircle size={13} />
                Verified Campus Ambassador {ambassadorHall ? `• ${ambassadorHall}` : ''}
              </span>
            )}
            {confirmedReferralOrders >= 5 && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-400/30">
                <Truck size={13} />
                VIP Free Delivery Unlocked
              </span>
            )}
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-white">Campus Ambassador & Referral Hub</h1>
          <p className="text-slate-400 mt-1">
            Give friends <strong className="text-emerald-400">GH₵ {buyerDiscount.toFixed(2)} OFF</strong> · Earn{' '}
            <strong className="text-emerald-400">GH₵ {effectiveCommissionPerOrder.toFixed(2)} cash</strong> +{' '}
            <strong className="text-blue-400">200 pts</strong> per order + unlock VIP campus perks
          </p>
        </div>

        {referralCode && (
          <button
            type="button"
            onClick={() => setShowCertificateModal(true)}
            className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold transition"
          >
            <Award size={16} />
            View Career Certificate
          </button>
        )}
      </div>

      {feedbackMsg && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
            feedbackMsg.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
              : 'bg-red-500/15 border-red-500/40 text-red-200'
          }`}
        >
          <span className="text-sm font-semibold">{feedbackMsg.text}</span>
          <button onClick={() => setFeedbackMsg(null)} className="text-white/70 hover:text-white">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Referral Code + WhatsApp Flyer Generator Card */}
      <div className={`bg-gradient-to-br ${currentTier.gradientClass} backdrop-blur-xl rounded-2xl border p-6 sm:p-8`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex-1 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-bold text-white mb-1">
                  {isOfficialAmbassador ? 'Your Official Ambassador Code' : 'Your Student Referral Code'}
                </h2>
                <p className="text-slate-300 text-sm">
                  Works at both <strong>Student Checkout</strong> and <strong>Parent/Guest Checkout</strong>
                </p>
              </div>
              <Gift className="text-emerald-400 shrink-0" size={32} />
            </div>

            {referralCode ? (
              <div className="space-y-4">
                <div className="bg-slate-950/60 rounded-xl p-4 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Promo / Referral Code</p>
                    <p className="text-3xl font-extrabold text-emerald-400 font-mono tracking-widest mt-0.5">
                      {referralCode}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="text-xs text-slate-400 block">Your Current Rate</span>
                    <span className="text-lg font-extrabold text-white">
                      GH₵ {effectiveCommissionPerOrder.toFixed(2)} / order
                    </span>
                    {currentTier.boost > 0 && (
                      <span className="block text-[11px] font-bold text-amber-400">
                        Includes +GH₵ {currentTier.boost}/order {currentTier.short} Boost!
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <button
                    onClick={handleCopyCode}
                    className="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-4 py-3 rounded-xl transition flex items-center justify-center gap-2 text-sm shadow-lg shadow-blue-600/20"
                  >
                    <Copy size={16} />
                    {copied ? 'Copied!' : 'Copy Code'}
                  </button>

                  <button
                    onClick={handleCopyLink}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-4 py-3 rounded-xl transition flex items-center justify-center gap-2 text-sm shadow-lg shadow-indigo-600/20"
                  >
                    <Share2 size={16} />
                    Copy Signup Link
                  </button>

                  <button
                    onClick={handleShareWhatsApp}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-4 py-3 rounded-xl transition flex items-center justify-center gap-2 text-sm shadow-lg shadow-emerald-600/20"
                  >
                    <Send size={16} />
                    Share on WhatsApp
                  </button>

                  <button
                    onClick={handleDownloadWhatsAppFlyer}
                    disabled={downloadingFlyer}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-4 py-3 rounded-xl transition flex items-center justify-center gap-2 text-sm shadow-lg shadow-amber-500/20"
                  >
                    <Download size={16} />
                    {downloadingFlyer ? 'Creating...' : 'WhatsApp Status Flyer'}
                  </button>
                </div>

                <div className="bg-slate-900/60 border border-white/10 rounded-xl p-3 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>
                    <strong className="text-white">Direct Signup Link:</strong>{' '}
                    <span className="font-mono text-blue-300 break-all">
                      {window.location.origin}/register?ref={referralCode}
                    </span>
                  </span>
                  {currentTier.nextOrders && (
                    <span className="text-amber-300 font-semibold shrink-0">
                      🔥 {Math.max(0, currentTier.nextOrders - confirmedReferralOrders)} more order(s) to unlock {currentTier.nextTierName}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center py-6">
                <p className="text-slate-300 mb-4">
                  Generate your unique referral code to give friends GH₵ {buyerDiscount.toFixed(2)} off and start earning cash commissions & freebies!
                </p>
                <button
                  onClick={handleGenerateCode}
                  disabled={generating}
                  className="bg-gradient-to-r from-blue-500 to-emerald-500 hover:shadow-lg hover:shadow-blue-500/50 disabled:opacity-50 text-white font-bold px-8 py-3.5 rounded-xl transition"
                >
                  {generating ? 'Generating...' : 'Generate My Referral Code'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Commission Wallet: Option A (MoMo Cash Payout) & Option B (Zero-Threshold Store Credit) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cash Payout Progress & Request Card */}
        <div className="lg:col-span-7 bg-gradient-to-br from-emerald-500/10 via-blue-500/10 to-slate-900/70 backdrop-blur-xl rounded-2xl border border-emerald-500/25 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-emerald-500/20 text-emerald-400 rounded-xl">
                <Wallet size={24} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Friday MoMo Cash Payout</h3>
                <p className="text-xs text-slate-300">
                  Paid Orders: <strong className="text-white">{confirmedReferralOrders}</strong> · Total Earned:{' '}
                  <strong className="text-emerald-400">GH₵ {totalEarned.toFixed(2)}</strong> · Paid/Converted:{' '}
                  <strong className="text-white">GH₵ {commissionPaid.toFixed(2)}</strong>
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-slate-400">Available Unpaid Balance</p>
              <p className="text-2xl font-extrabold text-emerald-400">
                GH₵ {unpaidOwed.toFixed(2)}{' '}
                <span className="text-xs font-normal text-slate-400">/ GH₵ {minPayoutAmount.toFixed(0)} MoMo min</span>
              </p>
            </div>
          </div>

          <div className="w-full bg-slate-800 rounded-full h-3 overflow-hidden border border-white/10">
            <div
              className="bg-gradient-to-r from-emerald-500 to-teal-400 h-3 rounded-full transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <div className="relative flex-1">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={momoPhone}
                onChange={(e) => setMomoPhone(e.target.value)}
                placeholder="Your MoMo Number (e.g. 0244123456)"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border border-white/15 rounded-xl text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            {payoutRequested && unpaidOwed >= minPayoutAmount ? (
              <div className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold">
                <Clock size={16} />
                Payout Requested {payoutRequestedAt ? `(${new Date(payoutRequestedAt).toLocaleDateString()})` : ''}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRequestMomoPayout}
                disabled={!isEligibleForMomo || requestingPayout}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-extrabold transition flex items-center justify-center gap-2 shrink-0"
              >
                <Send size={15} />
                {requestingPayout
                  ? 'Requesting...'
                  : isEligibleForMomo
                  ? `Request GH₵ ${unpaidOwed.toFixed(2)} MoMo Payout`
                  : `Unlock MoMo at GH₵ ${minPayoutAmount.toFixed(0)} (Need GH₵ ${remainingAmount.toFixed(0)} more)`}
              </button>
            )}
          </div>
        </div>

        {/* Zero-Threshold Instant Store Credit Card */}
        <div className="lg:col-span-5 bg-gradient-to-br from-purple-600/15 via-indigo-600/10 to-slate-900/70 backdrop-blur-xl rounded-2xl border border-purple-500/30 p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-purple-500/20 text-purple-300 border border-purple-400/30">
                <Sparkles size={12} />
                ZERO MINIMUM THRESHOLD
              </span>
              <Coins className="text-purple-400" size={22} />
            </div>
            <h3 className="text-lg font-bold text-white">Use on Your Next Food Bundle Now</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Referred even <strong>1 friend</strong>? You don&apos;t have to wait for the GH₵ {minPayoutAmount.toFixed(0)} MoMo minimum! Convert your{' '}
              <strong className="text-purple-300">GH₵ {unpaidOwed.toFixed(2)}</strong> balance into{' '}
              <strong className="text-white">{Math.round(unpaidOwed * loyaltyRedemptionRatio).toLocaleString()} Loyalty Points</strong> (worth{' '}
              <strong className="text-emerald-400">GH₵ {unpaidOwed.toFixed(2)} off</strong> at Checkout).
            </p>
          </div>

          <div className="space-y-2">
            {storeCreditConverted > 0 && (
              <p className="text-[11px] text-purple-300 font-medium">
                ✓ Total converted to store credit so far: <strong>GH₵ {storeCreditConverted.toFixed(2)}</strong>
              </p>
            )}
            <button
              type="button"
              onClick={handleConvertStoreCredit}
              disabled={!enableStoreCredit || unpaidOwed <= 0 || convertingCredit}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-white font-bold text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-purple-600/20"
            >
              <Coins size={16} />
              {!enableStoreCredit
                ? 'Store Credit Conversion Paused by Admin'
                : convertingCredit
                ? 'Converting...'
                : unpaidOwed > 0
                ? `Convert GH₵ ${unpaidOwed.toFixed(2)} to Store Credit (${Math.round(unpaidOwed * loyaltyRedemptionRatio).toLocaleString()} pts)`
                : 'Refer 1 Friend to Convert Instant Store Credit'}
            </button>
          </div>
        </div>
      </div>

      {/* Milestone Freebies & Privileges Roadmap */}
      <div className="bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              <Sparkles className="text-amber-400" size={24} />
              Ambassador & Referrer Privilege Ladder
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Every paid order using your code unlocks higher commissions, automatic checkout perks, freebies, and career credentials
            </p>
          </div>
          <span className="text-xs font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-3.5 py-1.5 rounded-xl self-start sm:self-auto">
            Your Progress: {confirmedReferralOrders} Paid Order{confirmedReferralOrders === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {milestones.map((m) => {
            const Icon = m.icon;
            const unlocked = confirmedReferralOrders >= m.ordersRequired;
            const progress = Math.min(100, (confirmedReferralOrders / m.ordersRequired) * 100);

            return (
              <div
                key={m.key}
                className={`rounded-2xl p-5 border transition flex flex-col justify-between ${
                  unlocked
                    ? 'bg-emerald-500/10 border-emerald-500/40 shadow-lg shadow-emerald-500/5'
                    : 'bg-slate-900/50 border-white/10 opacity-90'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div
                      className={`p-2.5 rounded-xl ${
                        unlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-slate-400'
                      }`}
                    >
                      <Icon size={20} />
                    </div>
                    <span
                      className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full border ${
                        unlocked
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                          : 'bg-slate-800 text-slate-400 border-white/10'
                      }`}
                    >
                      {unlocked ? '✓ UNLOCKED' : `${m.ordersRequired} Paid Orders`}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-white mb-1">{m.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed mb-4">{m.description}</p>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 font-medium">{m.badge}</span>
                    <span className={unlocked ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
                      {Math.min(confirmedReferralOrders, m.ordersRequired)} / {m.ordersRequired} orders
                    </span>
                  </div>
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full ${unlocked ? 'bg-emerald-400' : 'bg-blue-500'}`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Campus Ambassador Leaderboard ("Top Hall Reps") */}
      {enableLeaderboard && (
      <div className="bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-2.5">
              <Trophy className="text-amber-400" size={26} />
              Campus Ambassador & Hall Leaderboard
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Top student referrers and official Hall Reps ranked by confirmed referred orders
            </p>
          </div>
          <div className="bg-amber-500/15 border border-amber-500/30 rounded-xl px-4 py-2 text-xs text-amber-200 font-semibold">
            🏆 #1 Rep of the Month wins a <strong>Free Comfort Bundle / GH₵ 200 Bonus!</strong>
          </div>
        </div>

        {leaderboard.length === 0 ? (
          <div className="bg-slate-900/40 border border-white/10 rounded-xl p-8 text-center text-slate-400 text-sm">
            Share your code to become the #1 Campus Ambassador on the leaderboard!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Ambassador / Student</th>
                  <th className="py-3 px-4">Hall / Campus</th>
                  <th className="py-3 px-4">Tier</th>
                  <th className="py-3 px-4 text-right">Paid Orders Referred</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-sm">
                {leaderboard.map((entry) => {
                  const isCurrentUser =
                    referralCode && entry.code.toUpperCase() === referralCode.toUpperCase();
                  return (
                    <tr
                      key={entry.code}
                      className={`transition ${
                        isCurrentUser ? 'bg-emerald-500/15 font-semibold' : 'hover:bg-white/5'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-extrabold ${
                            entry.rank_num === 1
                              ? 'bg-amber-400 text-slate-950'
                              : entry.rank_num === 2
                              ? 'bg-slate-300 text-slate-950'
                              : entry.rank_num === 3
                              ? 'bg-orange-400 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          #{entry.rank_num}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-white">
                        <div className="flex items-center gap-2">
                          <span>{entry.display_name}</span>
                          {isCurrentUser && (
                            <span className="text-[10px] font-extrabold bg-emerald-500 text-slate-950 px-2 py-0.5 rounded-full">
                              YOU
                            </span>
                          )}
                          {entry.is_official_ambassador && (
                            <span className="text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full">
                              Official Rep
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">{entry.hall}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                            entry.tier === 'Gold'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                              : entry.tier === 'Silver'
                              ? 'bg-slate-300/20 text-slate-200 border-slate-300/40'
                              : 'bg-orange-500/15 text-orange-300 border-orange-400/30'
                          }`}
                        >
                          {entry.tier}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-extrabold text-emerald-400">
                        {entry.confirmed_orders}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Stats Cards */}
      <div className="grid md:grid-cols-3 gap-6">
        <div className="bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 p-6 border-l-4 border-l-blue-500">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-400">Total Link Signups</h3>
            <Users className="text-blue-400" size={24} />
          </div>
          <p className="text-3xl font-bold text-white">{totalReferrals}</p>
          <p className="text-sm text-slate-500 mt-2">Friends who registered via your link</p>
        </div>

        <div className="bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 p-6 border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-400">Confirmed Code Orders</h3>
            <CheckCircle className="text-emerald-400" size={24} />
          </div>
          <p className="text-3xl font-bold text-white">{confirmedReferralOrders}</p>
          <p className="text-sm text-slate-500 mt-2">Paid student & guest orders using your code</p>
        </div>

        <div className="bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 p-6 border-l-4 border-l-purple-500">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-400">200-Pt Signup Bonuses</h3>
            <Gift className="text-purple-400" size={24} />
          </div>
          <p className="text-3xl font-bold text-white">{rewardsEarned}</p>
          <p className="text-sm text-slate-500 mt-2">+200 bonus points awarded ({successfulReferrals} signups)</p>
        </div>
      </div>

      {/* Info Banner */}
      {referralCode && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex gap-3">
          <AlertCircle className="text-amber-400 flex-shrink-0 mt-0.5" size={20} />
          <div>
            <h3 className="font-semibold text-amber-100">How Your Perks Work Automatically at Checkout</h3>
            <p className="text-amber-200/80 text-sm mt-1">
              Once you reach <strong>3 referred orders</strong>, your next personal Food Bundle order at Checkout automatically gets tagged with a <strong>Free Kitchen Add-on Pack</strong> and <strong>VIP Priority Packing</strong>. At <strong>5 referred orders</strong>, your personal delivery fee is automatically waived (GH₵ 0.00)!
            </p>
          </div>
        </div>
      )}

      {/* Referrals List */}
      <div>
        <h2 className="text-2xl font-bold text-white mb-4">Referred Signups via Your Link</h2>

        {invitedReferrals.length === 0 ? (
          <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-sm p-12 text-center">
            <Users className="w-16 h-16 text-slate-500 mx-auto mb-4" />
            <p className="text-slate-300 text-lg mb-2">No link signups yet</p>
            <p className="text-slate-500 text-sm">
              {referralCode
                ? `Note: Anyone who types your promo code (${referralCode}) directly at Student or Guest Checkout is already counted in your Confirmed Code Orders above!`
                : 'Generate a referral code to get started!'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {invitedReferrals.map((referral) => (
              <div
                key={referral.id}
                className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-sm p-6 hover:border-blue-500/30 transition"
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <p className="font-mono bg-slate-900/50 border border-white/5 px-3 py-1 rounded-lg text-sm font-semibold text-white">
                        {referral.referral_code}
                      </p>
                      <div className="flex gap-2">
                        {referral.referred_id ? (
                          <span className="inline-flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-3 py-1 rounded-full text-xs font-semibold">
                            <CheckCircle size={14} />
                            Completed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 px-3 py-1 rounded-full text-xs font-semibold">
                            <Clock size={14} />
                            Pending
                          </span>
                        )}
                        {(referral.reward_given === true || referral.reward_status === 'given') && (
                          <span className="inline-flex items-center gap-1 bg-blue-500/10 border border-blue-500/20 text-blue-400 px-3 py-1 rounded-full text-xs font-semibold">
                            <Gift size={14} />
                            +200 Points Given
                          </span>
                        )}
                      </div>
                    </div>

                    {referral.referred_email && (
                      <p className="text-slate-400 text-sm">
                        <span className="font-medium text-slate-300">Email:</span> {referral.referred_email}
                      </p>
                    )}

                    <p className="text-slate-500 text-xs mt-2">
                      Created {new Date(referral.created_at).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-right">
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Status</p>
                      <p className="text-sm font-semibold text-white">
                        {referral.referred_id ? 'Signup Complete' : 'Awaiting Signup'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Official Career Certificate Preview & Print Modal */}
      {showCertificateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden">
            <div className="bg-slate-900 px-6 py-4 flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <Award className="text-amber-400" size={20} />
                <h3 className="font-bold text-base">Official Campus Growth & Marketing Associate Certificate</h3>
              </div>
              <button onClick={() => setShowCertificateModal(false)} className="text-slate-400 hover:text-white">
                <X size={20} />
              </button>
            </div>

            <div className="p-6 sm:p-8">
              <div className="border-4 border-double border-amber-600/70 rounded-xl p-6 sm:p-8 bg-gradient-to-br from-amber-50/40 via-white to-emerald-50/30 text-center space-y-4 relative">
                {!isOfficialAmbassador && confirmedReferralOrders < 50 && (
                  <div className="bg-amber-100 text-amber-900 text-xs font-bold px-3 py-1.5 rounded-full inline-block mb-1">
                    Preview Mode — Unlocks Automatically for Official Ambassadors or at 50 Referred Orders
                  </div>
                )}
                <p className="text-xs font-extrabold uppercase tracking-[0.25em] text-emerald-700">
                  FOOD BUNDLE GHANA • CAMPUS LEADERSHIP PROGRAM
                </p>
                <h2 className="text-2xl sm:text-3xl font-serif font-bold text-slate-900">
                  Certificate of Growth & Marketing Excellence
                </h2>
                <p className="text-xs text-slate-500">This is proudly presented to</p>
                <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 underline decoration-amber-500 decoration-2 underline-offset-8">
                  {profile?.full_name || 'Campus Ambassador'}
                </p>
                <p className="text-sm text-slate-700 max-w-lg mx-auto leading-relaxed pt-2">
                  In recognition of outstanding campus leadership, student community growth, and digital marketing achievement as a{' '}
                  <strong>{currentTier.name}</strong> (Code: <strong className="font-mono">{referralCode}</strong>
                  {ambassadorHall ? ` • ${ambassadorHall}` : ''}) with <strong>{confirmedReferralOrders}</strong> confirmed campus deliveries.
                </p>

                <div className="grid grid-cols-2 gap-6 pt-6 mt-6 border-t border-slate-200 text-xs text-slate-600">
                  <div>
                    <p className="font-bold text-slate-900">Food Bundle Management</p>
                    <p>Director of Campus Operations</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">{new Date().toLocaleDateString()}</p>
                    <p>Credential ID: FB-{referralCode}</p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setShowCertificateModal(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold rounded-xl flex items-center gap-2"
                >
                  <Printer size={16} />
                  Print / Save as PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
