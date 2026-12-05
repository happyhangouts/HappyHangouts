import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Clock,
  X,
  Radio,
  Briefcase,
  LayoutDashboard,
  LogOut,
  User as UserIcon,
  Calendar,
  ShieldAlert,
  ShieldCheck,
  Home,
  CalendarCheck,
  MessageCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { audio, setupGlobalAudioListeners } from "./utils/audio";
import { submitToGoogleSheets } from "./lib/googleSheets";
import { analytics } from "./utils/analytics";
import { useAuth } from "./contexts/AuthContext";
import {
  DurationKey,
  MAX_DURATION_MINUTES,
  db,
  durationKeyToMinutes,
  formatDurationLabel,
  getPricingBreakdown,
  minutesToDurationKey,
  normalizeDocId,
} from "./lib/firebase";
import {
  BookingRecord,
  PartnerRecord,
  createBookingRecord,
  isPartnerPhotoUnlocked,
  subscribeSeekerBookings,
  updateBookingStatus,
} from "./lib/bookings";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import HangoutRequestDispatcher from "./components/HangoutRequestDispatcher";
import FaqSection from "./components/FaqSection";
import AuthBookingGateModal from "./components/AuthBookingGateModal";
import AdminPortal from "./components/AdminPortal";
import PartnerPortal from "./components/PartnerPortal";
import SeekerBookingsModal from "./components/SeekerBookingsModal";
import ReportExperienceModal from "./components/ReportExperienceModal";
import PartnerDetailModal, { PartnerBookingDraft } from "./components/PartnerDetailModal";
import ExperiencePartnerPickerModal, {
  SeekerPickerPreferences,
} from "./components/ExperiencePartnerPickerModal";
import ProtectedRoute from "./components/ProtectedRoute";
import PaymentCheckoutModal from "./components/PaymentCheckoutModal";
import ReviewModal from "./components/ReviewModal";
import MergingHandsAnimationModal from "./components/MergingHandsAnimationModal";
import ActiveHangoutModal from "./components/ActiveHangoutModal";
import BookingDetailsModal from "./components/BookingDetailsModal";
import SeekerHomeTab from "./components/SeekerHomeTab";
import SeekerBookingsTab from "./components/SeekerBookingsTab";
import SeekerBlueLightTab from "./components/SeekerBlueLightTab";
import SeekerProfileTab from "./components/SeekerProfileTab";
import RoleGatewayScreen from "./components/RoleGatewayScreen";
import DurationUpgradeStepper from "./components/DurationUpgradeStepper";
import HangoutChatDrawer, {
  HangoutChatContext,
  HangoutChatPartnerInfo,
} from "./components/HangoutChatDrawer";
import HangoutMessagesDrawer, {
  HangoutMessageThreadItem,
} from "./components/HangoutMessagesDrawer";
import {
  HangoutChatThreadRecord,
  getCanonicalChatThreadId,
  subscribeMyHangoutChats,
} from "./lib/chat";
import {
  SEEKER_TIME_SLOTS,
  SeekerTimeSlotFilter,
  UnifiedPartnerCardItem,
  getCuratedPartnerReviews,
  getDiscoveryCoreCategories,
  inferSlotKeysFromTime,
} from "./lib/seekerDiscovery";
import {
  BookingRequestRecord,
  ReviewRecord,
  respondToProposalBySeeker,
  subscribeAllOpenAvailabilitySlots,
  subscribeApprovedPartners,
  subscribePublishedReviews,
  subscribeSeekerBookingRequests,
  subscribeSeekerReviews,
} from "./lib/marketplace";
import {
  PaymentRecord,
  requestBookingRefundBySeeker,
  subscribeSeekerPayments,
} from "./lib/payments";
import { NotificationRecord, subscribeMyNotifications } from "./lib/notifications";
import {
  GuardianDispatchRecord,
  HangoutSessionRecord,
  claimBluePointsForCompletedSession,
  isBookingCancelledOrClosed,
  selfTestAutoAcceptBooking,
  selfTestAutoConfirmBookingRequest,
  subscribeGuardianSosDispatches,
  subscribeMyHangoutSessions,
} from "./lib/hangoutSessions";
import {
  CategoryRateTier,
  PartnerAvailabilitySlotRecord,
  PartnerProfileRecord,
  getPartnerDurationRate,
  getPartnerRateRange,
  getPartnerRatesForCategory,
  getTierPriceForMinutes,
} from "./lib/partners";
import AuthPage from "./pages/AuthPage";
import SeekerWorkspacePage from "./pages/SeekerWorkspacePage";
import PartnerWorkspacePage from "./pages/PartnerWorkspacePage";
import AdminWorkspacePage from "./pages/AdminWorkspacePage";

import interestBadmintonCourtImg from "./assets/images/interest_badminton_rackets_1794904217019.jpg";
import interestPickleballCourtImg from "./assets/images/interest_pickleball_court_1794650754588.jpg";
import interestSunderTrailImg from "./assets/images/interest_sunder_trail_1794643861853.jpg";
import interestSundayPhotowalkImg from "./assets/images/interest_sunday_photowalk_1794650756069.jpg";
import interestAravalliTrekImg from "./assets/images/interest_aravalli_trek_1794643864039.jpg";
import interestWeekendHikeImg from "./assets/images/interest_weekend_hike_1794650755581.jpg";
import interestBoardgamesChaiImg from "./assets/images/interest_boardgames_chai_1794643864116.jpg";
import interestChessCafeImg from "./assets/images/interest_chess_cafe_1794650755399.jpg";
import interestRunningTrackImg from "./assets/images/interest_running_track_1794643865023.jpg";
import interestLodhiJogImg from "./assets/images/interest_lodhi_jog_1794650754028.jpg";
import interestGalaPlusOneImg from "./assets/images/interest_gala_plusone_1796377434470.jpg";
import interestFounderBrainstormImg from "./assets/images/interest_founder_brainstorm_1796377433961.jpg";
import interestAcousticGuitarImg from "./assets/images/interest_acoustic_guitar_1794643864040.jpg";
import cyberhubTerraceCoffeeImg from "./assets/images/cyberhub_terrace_coffee_1794643257959.jpg";
import partnerUjjwalImg from "./assets/images/partner_ujjwal_1794643864904.jpg";
import partnerSonikaImg from "./assets/images/partner_sonika_1794643865588.jpg";
import partnerJyotiImg from "./assets/images/partner_jyoti_1794643866173.jpg";
import partnerFalguniImg from "./assets/images/partner_falguni_1794643867369.jpg";
import partnerAaravImg from "./assets/images/partner_aarav_1794643885821.jpg";
import partnerMeeraImg from "./assets/images/partner_meera_1794643868002.jpg";
import partnerKabirImg from "./assets/images/partner_kabir_1794643868632.jpg";
import partnerAnanyaImg from "./assets/images/partner_ananya_1794643868202.jpg";
import partnerRohanImg from "./assets/images/partner_rohan_1794643868750.jpg";
import partnerDevImg from "./assets/images/partner_dev_1794643869685.jpg";

export type FoundingActivityId =
  | "running"
  | "rackets"
  | "hike"
  | "games_cafe"
  | "photowalk"
  | "events_plusone"
  | "founder_jam";
export type FoundingSlotKey = "weekday_mornings" | "weekday_evenings" | "saturday_morning" | "saturday_evening" | "sunday_morning";

export interface CompanionProfile {
  id: string;
  name: string;
  womenCaptainName: string;
  experienceTitle: string;
  experienceDuration: string;
  emoji: string;
  act: FoundingActivityId;
  categoryLabel: string;
  slotKey: FoundingSlotKey;
  slotLabel: string;
  rating: number;
  city: "Gurugram" | "Delhi";
  location: string;
  vibeText: string;
  goals: string;
  hobbies: string[];
  interestPhoto: string;
  interestPhotoAlt: string;
  partnerPhoto: string;
  partnerPhotoAlt: string;
  bgColor: string;
  badge?: string;
  rates: CategoryRateTier;
}

export type HangoutDurationKey = DurationKey;

export const COMPANIONS: CompanionProfile[] = [
  {
    id: "p-gala-1",
    name: "Raghavendra Singh",
    womenCaptainName: "Shruti Aggarwal",
    experienceTitle: "Shaadi, Sangeet & Reception Plus-One",
    experienceDuration: "90 min",
    emoji: "🎊",
    act: "events_plusone",
    categoryLabel: "Festive & gala plus-one",
    slotKey: "saturday_evening",
    slotLabel: "Saturday evening",
    rating: 4.9,
    city: "Delhi",
    location: "Khan Market & South Delhi Venues, Delhi",
    vibeText: "Polished, warm wedding & reception plus-one — sharp conversation at family tables and festive sangeet energy.",
    goals: "Show up to weddings, receptions & cultural galas with genuine, stress-free company.",
    hobbies: ["Wedding & sangeet plus-one", "Festive etiquette", "Event banter"],
    interestPhoto: interestGalaPlusOneImg,
    interestPhotoAlt: "Golden fairy lights, marigold garlands, brass lanterns and courtyard reception table",
    partnerPhoto: partnerAaravImg,
    partnerPhotoAlt: "Verified Hangout Partner Raghavendra Singh at a sunny courtyard venue",
    bgColor: "#ffd6a5",
    badge: "Events & Galas",
    rates: { pricing30mInr: 449, pricing1hInr: 799, pricing2hInr: 1449, pricing3hInr: 1999 }
  },
  {
    id: "p-founder-1",
    name: "Aaryan Gupta",
    womenCaptainName: "Nandini Sharma",
    experienceTitle: "Venture Jam & Pitch Soundboard",
    experienceDuration: "60 min",
    emoji: "💡",
    act: "founder_jam",
    categoryLabel: "Venture jam & idea lab",
    slotKey: "weekday_evenings",
    slotLabel: "Weekday evenings",
    rating: 5.0,
    city: "Gurugram",
    location: "DLF CyberHub & 32nd Avenue, Gurugram",
    vibeText: "Live notebook whiteboarding, honest product critique & GTM strategy over specialty coffee.",
    goals: "Stress-test early startup concepts, pitch narratives, and weekend builds without investor stiffness.",
    hobbies: ["Pitch deck critique", "GTM & user loops", "Whiteboard ideation"],
    interestPhoto: interestFounderBrainstormImg,
    interestPhotoAlt: "Sunlit courtyard cafe table with two iced coffees and an open product wireframe notebook",
    partnerPhoto: partnerKabirImg,
    partnerPhotoAlt: "Verified Hangout Partner Aaryan Gupta outdoors in afternoon sunlight",
    bgColor: "#c7d2fe",
    badge: "Idea Lab",
    rates: { pricing30mInr: 299, pricing1hInr: 549, pricing2hInr: 999, pricing3hInr: 1399 }
  },
  {
    id: "p-7",
    name: "Dev Malhotra",
    womenCaptainName: "Riya Verma",
    experienceTitle: "Sunrise 5K Track Pacing & Stretch",
    experienceDuration: "60 min",
    emoji: "🏃",
    act: "running",
    categoryLabel: "Running buddy",
    slotKey: "weekday_mornings",
    slotLabel: "Weekday mornings",
    rating: 4.8,
    city: "Gurugram",
    location: "Tau Devi Lal Park & Sector 52, Gurugram",
    vibeText: "Guided dawn 5K park loops, steady pacing & cooldown stretch.",
    goals: "Consistent weekday morning 5K runs before work with zero flakes.",
    hobbies: ["5K track pacing", "Dawn park loops", "Endurance cooldown"],
    interestPhoto: interestRunningTrackImg,
    interestPhotoAlt: "Running shoes and track setup at sunrise",
    partnerPhoto: partnerDevImg,
    partnerPhotoAlt: "Verified Hangout Partner Dev Malhotra after a morning park run",
    bgColor: "#a8f0c6",
    badge: "Weekday AM",
    rates: { pricing30mInr: 199, pricing1hInr: 349, pricing2hInr: 649, pricing3hInr: 899 }
  },
  {
    id: "p-falguni",
    name: "Falguni Baddi",
    womenCaptainName: "Falguni Baddi",
    experienceTitle: "Lodhi Garden 6:30 AM Jog & Loop",
    experienceDuration: "60 min",
    emoji: "🏃",
    act: "running",
    categoryLabel: "Running buddy",
    slotKey: "weekday_mornings",
    slotLabel: "Weekday mornings",
    rating: 4.9,
    city: "Delhi",
    location: "Lodhi Garden Jogging Track, Delhi",
    vibeText: "Easy 6:30 AM conversational jogs, mobility drills & post-run chai.",
    goals: "A refreshing weekday morning jogging ritual under Lodhi Garden trees.",
    hobbies: ["Conversational 5K jog", "Mobility warm-ups", "Post-run chai"],
    interestPhoto: interestLodhiJogImg,
    interestPhotoAlt: "Dawn running gear on a sunlit New Delhi jogging path",
    partnerPhoto: partnerFalguniImg,
    partnerPhotoAlt: "Verified Hangout Partner Falguni Baddi in morning sunlight",
    bgColor: "#a8f0c6",
    badge: "Weekday AM",
    rates: { pricing30mInr: 219, pricing1hInr: 379, pricing2hInr: 699, pricing3hInr: 969 }
  },
  {
    id: "p-ujjwal",
    name: "Ujjwal Poonia",
    womenCaptainName: "Neha Singh",
    experienceTitle: "After-Work Doubles Badminton Smash",
    experienceDuration: "60 min",
    emoji: "🏸",
    act: "rackets",
    categoryLabel: "Pickleball or badminton",
    slotKey: "weekday_evenings",
    slotLabel: "Weekday evenings",
    rating: 4.9,
    city: "Gurugram",
    location: "Sector 29 & DLF Phase 4, Gurugram",
    vibeText: "Indoor badminton rallies, rotating doubles & net drills.",
    goals: "Unplug after work with competitive indoor court sets and steady rallies.",
    hobbies: ["Badminton doubles", "Footwork drills", "Evening rallies"],
    interestPhoto: interestBadmintonCourtImg,
    interestPhotoAlt: "Two badminton rackets and shuttlecocks on an indoor wooden court",
    partnerPhoto: partnerUjjwalImg,
    partnerPhotoAlt: "Verified Hangout Partner Ujjwal Poonia at an indoor court lounge",
    bgColor: "#7cc4ff",
    badge: "Weekday PM",
    rates: { pricing30mInr: 299, pricing1hInr: 549, pricing2hInr: 999, pricing3hInr: 1399 }
  },
  {
    id: "p-1",
    name: "Aarav Mehta",
    womenCaptainName: "Pooja Nair",
    experienceTitle: "Floodlit Pickleball & Court Rally Hour",
    experienceDuration: "60 min",
    emoji: "🏓",
    act: "rackets",
    categoryLabel: "Pickleball or badminton",
    slotKey: "weekday_evenings",
    slotLabel: "Weekday evenings",
    rating: 4.9,
    city: "Delhi",
    location: "Siri Fort & South Delhi Courts, Delhi",
    vibeText: "Floodlit evening pickleball dinks, fast rallies & beginner-friendly play.",
    goals: "Fast, social evening pickleball or badminton sets across South Delhi courts.",
    hobbies: ["Pickleball matches", "Badminton rallies", "Court drills"],
    interestPhoto: interestPickleballCourtImg,
    interestPhotoAlt: "Pickleball paddles and ball beside a net under evening floodlights",
    partnerPhoto: partnerAaravImg,
    partnerPhotoAlt: "Verified Hangout Partner Aarav Mehta outdoors by green courts",
    bgColor: "#7cc4ff",
    badge: "Fast Confirm",
    rates: { pricing30mInr: 319, pricing1hInr: 579, pricing2hInr: 1049, pricing3hInr: 1449 }
  },
  {
    id: "p-3",
    name: "Kabir Sen",
    womenCaptainName: "Aditi Rao",
    experienceTitle: "Aravalli Sunrise Ridge Hike & Chai",
    experienceDuration: "90 min",
    emoji: "🥾",
    act: "hike",
    categoryLabel: "Weekend hike",
    slotKey: "saturday_morning",
    slotLabel: "Saturday morning",
    rating: 4.9,
    city: "Gurugram",
    location: "Aravalli Biodiversity Ridge, Gurugram",
    vibeText: "Guided Saturday sunrise ridge hike, scenic viewpoints & hot chai.",
    goals: "Step away from screens for an energizing Saturday dawn trail walk.",
    hobbies: ["Ridge hiking", "Scenic viewpoints", "Sunrise chai"],
    interestPhoto: interestAravalliTrekImg,
    interestPhotoAlt: "Trail gear and compass overlooking sunlit Aravalli ridge hills",
    partnerPhoto: partnerKabirImg,
    partnerPhotoAlt: "Verified Hangout Partner Kabir Sen on a golden sunrise trail",
    bgColor: "#ff6b4a",
    badge: "Saturday AM",
    rates: { pricing30mInr: 349, pricing1hInr: 599, pricing2hInr: 1099, pricing3hInr: 1499 }
  },
  {
    id: "p-sonika",
    name: "Sonika Sharma",
    womenCaptainName: "Sonika Sharma",
    experienceTitle: "Sanjay Van Forest Trail & Reset",
    experienceDuration: "90 min",
    emoji: "🥾",
    act: "hike",
    categoryLabel: "Weekend hike",
    slotKey: "saturday_morning",
    slotLabel: "Saturday morning",
    rating: 4.9,
    city: "Delhi",
    location: "Sanjay Van & Mangar Bani Trail, Delhi NCR",
    vibeText: "Refreshing Saturday morning forest trail hike & unhurried conversation.",
    goals: "Kick off the weekend outdoors with 10K forest steps and great company.",
    hobbies: ["Forest trail hikes", "Trail stretching", "Morning chai"],
    interestPhoto: interestWeekendHikeImg,
    interestPhotoAlt: "Hiking pack and flask overlooking green Aravalli forest trails",
    partnerPhoto: partnerSonikaImg,
    partnerPhotoAlt: "Verified Hangout Partner Sonika Sharma in morning sunlight",
    bgColor: "#ffc933",
    badge: "Saturday AM",
    rates: { pricing30mInr: 329, pricing1hInr: 579, pricing2hInr: 1049, pricing3hInr: 1449 }
  },
  {
    id: "p-5",
    name: "Rohan Verma",
    womenCaptainName: "Kriti Malhotra",
    experienceTitle: "32nd Ave Board Games & Courtyard Chai",
    experienceDuration: "90 min",
    emoji: "🎲",
    act: "games_cafe",
    categoryLabel: "Chess or board games at a café",
    slotKey: "saturday_evening",
    slotLabel: "Saturday evening",
    rating: 4.8,
    city: "Gurugram",
    location: "32nd Avenue Courtyard Cafés, Gurugram",
    vibeText: "Screen-free Saturday evening Catan, Splendor & sunlit café banter.",
    goals: "Unwind over tactile strategy board games and chai in a sunlit courtyard.",
    hobbies: ["Catan & strategy", "Café chess", "Courtyard chai"],
    interestPhoto: interestBoardgamesChaiImg,
    interestPhotoAlt: "Strategy board game tiles, dice, and terracotta chai cups on wood table",
    partnerPhoto: partnerRohanImg,
    partnerPhotoAlt: "Verified Hangout Partner Rohan Verma at an outdoor café table",
    bgColor: "#7cc4ff",
    badge: "Saturday PM",
    rates: { pricing30mInr: 229, pricing1hInr: 399, pricing2hInr: 729, pricing3hInr: 999 }
  },
  {
    id: "p-2",
    name: "Meera Reddy",
    womenCaptainName: "Meera Reddy",
    experienceTitle: "Khan Market Café Chess & Lattes",
    experienceDuration: "75 min",
    emoji: "♟️",
    act: "games_cafe",
    categoryLabel: "Chess or board games at a café",
    slotKey: "saturday_evening",
    slotLabel: "Saturday evening",
    rating: 4.9,
    city: "Delhi",
    location: "Khan Market & CyberHub Cafés, Delhi NCR",
    vibeText: "Casual over-the-board rapid chess, iced pour-overs & weekend talks.",
    goals: "Three relaxed over-the-board chess games at a cozy café table.",
    hobbies: ["Rapid café chess", "Board games", "Pour-over coffee"],
    interestPhoto: interestChessCafeImg,
    interestPhotoAlt: "Classic wooden chess board beside two iced lattes on a café table",
    partnerPhoto: partnerMeeraImg,
    partnerPhotoAlt: "Verified Hangout Partner Meera Reddy beside a sunny café window",
    bgColor: "#ffc933",
    badge: "Saturday PM",
    rates: { pricing30mInr: 249, pricing1hInr: 429, pricing2hInr: 779, pricing3hInr: 1079 }
  },
  {
    id: "p-jyoti",
    name: "Jyoti Nandal",
    womenCaptainName: "Jyoti Nandal",
    experienceTitle: "Sunder Nursery Heritage Photo Walk",
    experienceDuration: "90 min",
    emoji: "📸",
    act: "photowalk",
    categoryLabel: "Photo walk",
    slotKey: "sunday_morning",
    slotLabel: "Sunday morning",
    rating: 5.0,
    city: "Delhi",
    location: "Sunder Nursery & Humayun Trail, Delhi",
    vibeText: "Sunday sunrise heritage arches, natural light framing & chai stop.",
    goals: "Capture calm Mughal architecture on any phone or camera.",
    hobbies: ["35mm & phone framing", "Heritage walks", "Morning chai"],
    interestPhoto: interestSunderTrailImg,
    interestPhotoAlt: "Vintage camera, tote bag, and chai along a heritage garden cobblestone path",
    partnerPhoto: partnerJyotiImg,
    partnerPhotoAlt: "Verified Hangout Partner Jyoti Nandal in leafy morning sunlight",
    bgColor: "#a8f0c6",
    badge: "Sunday AM",
    rates: { pricing30mInr: 259, pricing1hInr: 449, pricing2hInr: 829, pricing3hInr: 1149 }
  },
  {
    id: "p-11",
    name: "Ananya Kapoor",
    womenCaptainName: "Ananya Kapoor",
    experienceTitle: "Lodhi Murals & Street Frame Photo Walk",
    experienceDuration: "90 min",
    emoji: "📸",
    act: "photowalk",
    categoryLabel: "Photo walk",
    slotKey: "sunday_morning",
    slotLabel: "Sunday morning",
    rating: 4.8,
    city: "Delhi",
    location: "Lodhi Art District & Mehrauli, Delhi",
    vibeText: "Street mural compositions, morning shadow play & coffee debrief.",
    goals: "Sunday morning street photography walk across Lodhi Art District.",
    hobbies: ["Street photography", "Mobile & camera", "Art district walk"],
    interestPhoto: interestSundayPhotowalkImg,
    interestPhotoAlt: "Classic silver camera and lens near sunlit New Delhi garden arches",
    partnerPhoto: partnerAnanyaImg,
    partnerPhotoAlt: "Verified Hangout Partner Ananya Kapoor outside a sunlit café",
    bgColor: "#ffc933",
    badge: "Sunday AM",
    rates: { pricing30mInr: 249, pricing1hInr: 429, pricing2hInr: 779, pricing3hInr: 1079 }
  },
  {
    id: "p-gala-2",
    name: "Shruti Aggarwal",
    womenCaptainName: "Shruti Aggarwal",
    experienceTitle: "Live Concert, Art Gala & Soirée Plus-One",
    experienceDuration: "90 min",
    emoji: "🎟️",
    act: "events_plusone",
    categoryLabel: "Festive & gala plus-one",
    slotKey: "saturday_evening",
    slotLabel: "Saturday evening",
    rating: 4.9,
    city: "Gurugram",
    location: "32nd Avenue & DLF CyberHub, Gurugram",
    vibeText: "Upbeat plus-one for live indie concerts, comedy nights, brand soirées & gallery previews.",
    goals: "Never miss a concert, art opening, or social evening just because friends cancelled.",
    hobbies: ["Live concerts & gigs", "Art gala openings", "Social host etiquette"],
    interestPhoto: interestAcousticGuitarImg,
    interestPhotoAlt: "Warm acoustic concert instruments and evening stage ambience",
    partnerPhoto: partnerSonikaImg,
    partnerPhotoAlt: "Verified Hangout Partner Shruti Aggarwal in warm evening light",
    bgColor: "#fbcfe8",
    badge: "Saturday PM",
    rates: { pricing30mInr: 399, pricing1hInr: 699, pricing2hInr: 1299, pricing3hInr: 1799 }
  },
  {
    id: "p-founder-2",
    name: "Vikram Sen",
    womenCaptainName: "Kavya Nair",
    experienceTitle: "Product Brainstorm & Creator Coffee",
    experienceDuration: "60 min",
    emoji: "☕",
    act: "founder_jam",
    categoryLabel: "Venture jam & idea lab",
    slotKey: "weekday_mornings",
    slotLabel: "Weekday mornings",
    rating: 4.9,
    city: "Delhi",
    location: "Khan Market Cafés & Connaught Place, Delhi",
    vibeText: "Zero-fluff MVP scoping, tech idea validation & creative founder sparring over cold brew.",
    goals: "Turn scattered startup or side-project notes into a sharp weekend launch roadmap.",
    hobbies: ["MVP & product critique", "Creator strategy", "Zero-fluff sparring"],
    interestPhoto: cyberhubTerraceCoffeeImg,
    interestPhotoAlt: "Specialty coffee cups on an outdoor sunlit urban cafe terrace",
    partnerPhoto: partnerMeeraImg,
    partnerPhotoAlt: "Verified Hangout Partner Vikram Sen outdoors by a cafe courtyard",
    bgColor: "#dbeafe",
    badge: "Weekday AM",
    rates: { pricing30mInr: 279, pricing1hInr: 499, pricing2hInr: 899, pricing3hInr: 1249 }
  }
];

export const FORM_INTERESTS_OPTIONS = [
  { id: "running", label: "Running buddy", desc: "Weekday mornings · 5K/10K pacing" },
  { id: "rackets", label: "Pickleball or badminton", desc: "Weekday evenings · Court rallies" },
  { id: "hike", label: "Weekend hike", desc: "Saturday morning · Aravalli & trails" },
  { id: "games_cafe", label: "Chess or board games at a café", desc: "Saturday evening · Courtyard banter" },
  { id: "photowalk", label: "Photo walk", desc: "Sunday morning · Heritage & street frames" },
  { id: "events_plusone", label: "Festive & gala plus-one", desc: "Evenings · Weddings, galas & concerts" },
  { id: "founder_jam", label: "Venture jam & idea lab", desc: "Cafés · Startup pitches & brainstorming" }
];

export const QUICK_HUBS = {
  Gurugram: [
    "Sector 29 Courts",
    "Tau Devi Lal Park",
    "Aravalli Ridge Trail",
    "32nd Avenue Cafés",
    "DLF CyberHub"
  ],
  Delhi: [
    "Lodhi Garden Track",
    "Siri Fort Complex",
    "Sanjay Van Trail",
    "Khan Market Cafés",
    "Sunder Nursery Park"
  ]
};

export const TIME_SLOT_OPTIONS = [
  { id: "weekday_mornings", label: "Weekday mornings — Running buddy", time: "Weekday mornings", icon: "🏃", tag: "Running buddy" },
  { id: "weekday_evenings", label: "Weekday evenings — Pickleball or badminton", time: "Weekday evenings", icon: "🏸", tag: "Pickleball or badminton" },
  { id: "saturday_morning", label: "Saturday morning — Weekend hike", time: "Saturday morning", icon: "🥾", tag: "Weekend hike" },
  { id: "saturday_evening", label: "Saturday evening — Chess or board games at a café", time: "Saturday evening", icon: "♟️", tag: "Chess or board games at a café" },
  { id: "sunday_morning", label: "Sunday morning — Photo walk", time: "Sunday morning", icon: "📸", tag: "Photo walk" }
];

type SeekerPrimaryTab = "home" | "bookings" | "bluelight" | "profile";
type AppEntryMode = "gateway" | "seeker" | "partner";

function getInitialEntryMode(): AppEntryMode {
  if (typeof window === "undefined") return "gateway";
  try {
    const param = new URLSearchParams(window.location.search).get("mode");
    if (param === "gateway" || param === "seeker" || param === "partner") {
      return param;
    }
  } catch {
    // ignore query param issues
  }
  return "gateway";
}

function MarketplaceHome() {
  const { firebaseUser, userProfile, isAdmin, logout } = useAuth();

  // Entry Role Gateway vs Isolated Seeker / Partner Interfaces
  const [activeMode, setActiveMode] = useState<AppEntryMode>(getInitialEntryMode);
  const [activeChat, setActiveChat] = useState<HangoutChatContext | null>(null);

  const switchMode = (mode: AppEntryMode) => {
    audio.playPageTransition();
    setActiveMode(mode);
    setAccountMenuOpen(false);
    try {
      if (window.location.search) {
        window.history.replaceState({}, "", window.location.pathname);
      }
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // 4-Tab Hangout Seeker Mobile App Navigation & Discovery State
  const [activeTab, setActiveTab] = useState<SeekerPrimaryTab>("home");
  const [discoveryCategory, setDiscoveryCategory] = useState("all");
  const [selectedCity, setSelectedCity] = useState<"all" | "Gurugram" | "Delhi">("all");
  const [selectedHub, setSelectedHub] = useState<string>("all");
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<SeekerTimeSlotFilter>("all");
  const [womenOnlyFilter, setWomenOnlyFilter] = useState(false);
  const [selectedDuration, setSelectedDuration] = useState<HangoutDurationKey>("30m");
  const [searchQuery, setSearchQuery] = useState("");
  const [blueLightBookingId, setBlueLightBookingId] = useState<string | null>(null);
  const [detailsBooking, setDetailsBooking] = useState<BookingRecord | null>(null);

  // Live Automated Marketplace & Passes Data
  const [approvedPartners, setApprovedPartners] = useState<PartnerProfileRecord[]>([]);
  const [openAvailabilitySlots, setOpenAvailabilitySlots] = useState<PartnerAvailabilitySlotRecord[]>([]);
  const [publishedReviews, setPublishedReviews] = useState<ReviewRecord[]>([]);

  const [seekerBookings, setSeekerBookings] = useState<BookingRecord[]>([]);
  const [seekerRequests, setSeekerRequests] = useState<BookingRequestRecord[]>([]);
  const [seekerReviews, setSeekerReviews] = useState<ReviewRecord[]>([]);
  const [seekerNotifications, setSeekerNotifications] = useState<NotificationRecord[]>([]);
  const [seekerPayments, setSeekerPayments] = useState<PaymentRecord[]>([]);
  const [hangoutSessions, setHangoutSessions] = useState<HangoutSessionRecord[]>([]);
  const [seekerChats, setSeekerChats] = useState<HangoutChatThreadRecord[]>([]);
  const [messagesDrawerOpen, setMessagesDrawerOpen] = useState(false);
  const [acceptedChatBanner, setAcceptedChatBanner] = useState<{
    title: string;
    subtitle: string;
    ctx: HangoutChatContext;
  } | null>(null);
  const knownAcceptedIdsRef = useRef<Set<string>>(new Set());
  const acceptedHydratedRef = useRef(false);

  // Modals & Portals State
  const [selectedLivePartner, setSelectedLivePartner] = useState<PartnerProfileRecord | null>(null);
  const [pickerExperience, setPickerExperience] = useState<CompanionProfile | null>(null);
  const [pendingBookingPartner, setPendingBookingPartner] = useState<PartnerProfileRecord | null>(null);
  const [pendingPartnerDraft, setPendingPartnerDraft] = useState<PartnerBookingDraft | null>(null);
  const [activePartnerDraft, setActivePartnerDraft] = useState<PartnerBookingDraft | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<"signup" | "signin">("signup");
  const [authDefaultRole, setAuthDefaultRole] = useState<"seeker" | "partner">("seeker");
  const [pendingBookingCompanion, setPendingBookingCompanion] = useState<CompanionProfile | null>(null);
  const [pendingWomenOnlyOverride, setPendingWomenOnlyOverride] = useState<boolean>(false);
  const [pendingCuratedPrefs, setPendingCuratedPrefs] = useState<SeekerPickerPreferences | null>(null);

  const [adminOpen, setAdminOpen] = useState(false);
  const [partnerPortalOpen, setPartnerPortalOpen] = useState(false);
  const [seekerBookingsOpen, setSeekerBookingsOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<CompanionProfile | null>(null);
  const [reportedIds, setReportedIds] = useState<string[]>([]);

  // Passes checkout, review & Blue Light modals
  const [checkoutRequest, setCheckoutRequest] = useState<BookingRequestRecord | null>(null);
  const [reviewBooking, setReviewBooking] = useState<BookingRecord | null>(null);
  const [passNotice, setPassNotice] = useState<string | null>(null);
  const [busyPassId, setBusyPassId] = useState<string | null>(null);
  const [activeHangoutPair, setActiveHangoutPair] = useState<{
    booking: BookingRecord;
    session: HangoutSessionRecord;
  } | null>(null);
  const [handsIntroPair, setHandsIntroPair] = useState<{
    booking: BookingRecord;
    session: HangoutSessionRecord;
  } | null>(null);
  const [guardianDispatches, setGuardianDispatches] = useState<
    GuardianDispatchRecord[]
  >([]);
  const seenActivationIdsRef = useRef<Set<string>>(new Set());
  const initialSessionHydratedRef = useRef(false);

  // Direct Booking Modal State (Curated partner fallback)
  const [bookingCompanion, setBookingCompanion] = useState<CompanionProfile | null>(null);
  const [bookingDate, setBookingDate] = useState("Tomorrow (Weekday)");
  const [bookingTime, setBookingTime] = useState("Weekday evenings");
  const [bookingStartHour, setBookingStartHour] = useState("5:00 PM");
  const [bookingDuration, setBookingDuration] = useState<HangoutDurationKey>("30m");
  const [bookingLocation, setBookingLocation] = useState("");
  const [bookingWomenOnly, setBookingWomenOnly] = useState(false);
  const [womenOnlyConfirmed, setWomenOnlyConfirmed] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [isDispatching, setIsDispatching] = useState(false);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);
  const [activeHappyKeyPin, setActiveHappyKeyPin] = useState<string | null>(null);
  const [activeCreatedBooking, setActiveCreatedBooking] = useState<BookingRecord | null>(null);
  const [autoAcceptDispatchBusy, setAutoAcceptDispatchBusy] = useState(false);
  const [unlockedPartnerIds, setUnlockedPartnerIds] = useState<string[]>([]);
  const [showFaq, setShowFaq] = useState(false);

  useEffect(() => {
    const cleanup = setupGlobalAudioListeners();
    return cleanup;
  }, []);

  useEffect(() => {
    const unsubPartners = subscribeApprovedPartners(setApprovedPartners);
    const unsubSlots = subscribeAllOpenAvailabilitySlots(setOpenAvailabilitySlots);
    const unsubReviews = subscribePublishedReviews(setPublishedReviews);
    return () => {
      unsubPartners();
      unsubSlots();
      unsubReviews();
    };
  }, []);

  useEffect(() => {
    if (!firebaseUser) {
      setSeekerBookings([]);
      setSeekerRequests([]);
      setSeekerReviews([]);
      setSeekerNotifications([]);
      setSeekerPayments([]);
      setHangoutSessions([]);
      setSeekerChats([]);
      setGuardianDispatches([]);
      setAcceptedChatBanner(null);
      knownAcceptedIdsRef.current.clear();
      acceptedHydratedRef.current = false;
      return;
    }
    const unsubBookings = subscribeSeekerBookings(firebaseUser.uid, setSeekerBookings);
    const unsubReqs = subscribeSeekerBookingRequests(firebaseUser.uid, setSeekerRequests);
    const unsubRevs = subscribeSeekerReviews(firebaseUser.uid, setSeekerReviews);
    const unsubNotifs = subscribeMyNotifications(firebaseUser.uid, setSeekerNotifications);
    const unsubPayments = subscribeSeekerPayments(firebaseUser.uid, setSeekerPayments);
    const unsubSessions = subscribeMyHangoutSessions(
      firebaseUser.uid,
      "seeker",
      setHangoutSessions
    );
    const unsubChats = subscribeMyHangoutChats(
      firebaseUser.uid,
      "seeker",
      setSeekerChats
    );
    const unsubGuardians = subscribeGuardianSosDispatches(
      firebaseUser.uid,
      setGuardianDispatches
    );
    return () => {
      unsubBookings();
      unsubReqs();
      unsubRevs();
      unsubNotifs();
      unsubPayments();
      unsubSessions();
      unsubChats();
      unsubGuardians();
    };
  }, [firebaseUser]);

  // Auto-claim Blue Points & play Merging Hands intro when both peers verify
  useEffect(() => {
    if (!userProfile || hangoutSessions.length === 0) return;

    const nextToClaim = hangoutSessions.find(
      (s) =>
        s.status === "COMPLETED" &&
        s.bluePointsAwarded > 0 &&
        userProfile.lastBluePointsSessionId !== s.bookingId &&
        localStorage.getItem(`hh_bp_claimed_${userProfile.uid}_${s.bookingId}`) !== "1"
    );
    if (nextToClaim) {
      claimBluePointsForCompletedSession(userProfile, nextToClaim).catch(() => {});
    }

    if (!initialSessionHydratedRef.current) {
      hangoutSessions.forEach((s) => {
        if (s.blueLightActive) seenActivationIdsRef.current.add(s.bookingId);
      });
      initialSessionHydratedRef.current = true;
      return;
    }

    const newlyActive = hangoutSessions.find(
      (s) =>
        s.blueLightActive &&
        s.status === "ACTIVE_BLUE_LIGHT" &&
        !seenActivationIdsRef.current.has(s.bookingId)
    );
    if (newlyActive) {
      seenActivationIdsRef.current.add(newlyActive.bookingId);
      const bk = seekerBookings.find((b) => b.bookingId === newlyActive.bookingId);
      if (bk) {
        setHandsIntroPair({ booking: bk, session: newlyActive });
      }
    }
  }, [hangoutSessions, seekerBookings, userProfile]);

  const getPartnerPriceForKey = (
    p: PartnerProfileRecord,
    durKey: HangoutDurationKey,
    categoryId?: string
  ) => getPartnerDurationRate(p, durKey, categoryId);

  const getTierFromRates = (rates: CategoryRateTier, durKey: HangoutDurationKey) =>
    getTierPriceForMinutes(rates, durationKeyToMinutes(durKey));

  const matchedLivePartnerForBooking = useMemo(() => {
    if (!bookingCompanion) return null;
    const primaryName = (
      bookingWomenOnly ? bookingCompanion.womenCaptainName : bookingCompanion.name
    )
      .trim()
      .toLowerCase();
    const altName = bookingCompanion.name.trim().toLowerCase();
    return (
      approvedPartners.find((p) => {
        const pName = p.displayName.trim().toLowerCase();
        return pName === primaryName || pName === altName;
      }) || null
    );
  }, [bookingCompanion, bookingWomenOnly, approvedPartners]);

  const liveSelectedPartner = useMemo(() => {
    if (!selectedLivePartner) return null;
    return (
      approvedPartners.find((p) => p.partnerId === selectedLivePartner.partnerId) ||
      selectedLivePartner
    );
  }, [approvedPartners, selectedLivePartner]);

  const bookingDurationMinutes = durationKeyToMinutes(bookingDuration);
  const customBookingModalPriceInr = matchedLivePartnerForBooking
    ? getPartnerPriceForKey(
        matchedLivePartnerForBooking,
        bookingDuration,
        bookingCompanion?.act
      )
    : bookingCompanion
    ? getTierFromRates(bookingCompanion.rates, bookingDuration)
    : undefined;
  const activeModalPricing = getPricingBreakdown(
    bookingDuration,
    false,
    customBookingModalPriceInr
  );
  const curatedModalNextPriceInr =
    bookingDurationMinutes < MAX_DURATION_MINUTES
      ? matchedLivePartnerForBooking
        ? getPartnerPriceForKey(
            matchedLivePartnerForBooking,
            minutesToDurationKey(bookingDurationMinutes + 30),
            bookingCompanion?.act
          )
        : bookingCompanion
        ? getTierFromRates(
            bookingCompanion.rates,
            minutesToDurationKey(bookingDurationMinutes + 30)
          )
        : undefined
      : undefined;
  const curatedModalNextIncrementInr =
    typeof curatedModalNextPriceInr === "number"
      ? Math.max(0, curatedModalNextPriceInr - activeModalPricing.chargedPriceInr)
      : 0;

  const openSlotCountsByPartner = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of openAvailabilitySlots) {
      map[s.partnerId] = (map[s.partnerId] || 0) + 1;
    }
    return map;
  }, [openAvailabilitySlots]);

  const partnerNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of approvedPartners) {
      map[p.partnerId] = p.displayName;
    }
    return map;
  }, [approvedPartners]);

  const partnerPhotoByKey = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of COMPANIONS) {
      map[c.id] = c.partnerPhoto;
      map[c.name] = c.partnerPhoto;
      map[c.womenCaptainName] = c.partnerPhoto;
    }
    for (const p of approvedPartners) {
      if (p.avatarUrl) {
        map[p.partnerId] = p.avatarUrl;
        map[p.displayName] = p.avatarUrl;
      }
    }
    return map;
  }, [approvedPartners]);

  const partnerInfoByKey = useMemo(() => {
    const map: Record<string, HangoutChatPartnerInfo> = {};
    for (const c of COMPANIONS) {
      const revCount = getCuratedPartnerReviews(c.id).length;
      const baseInfo: HangoutChatPartnerInfo = {
        name: c.name,
        photoUrl: c.partnerPhoto,
        city: c.city,
        hubs: [c.location],
        bio: c.vibeText,
        skills: c.hobbies,
        rating: c.rating,
        reviewCount: revCount,
        completedCount: 18,
      };
      map[c.id] = baseInfo;
      map[c.name] = baseInfo;
      map[c.womenCaptainName] = {
        ...baseInfo,
        name: c.womenCaptainName,
      };
    }
    for (const p of approvedPartners) {
      const liveInfo: HangoutChatPartnerInfo = {
        name: p.displayName,
        photoUrl: p.avatarUrl,
        city: p.city,
        hubs: p.hubs,
        bio: p.bio,
        skills: p.skills,
        rating: p.ratingAvg,
        reviewCount: p.reviewCount,
        completedCount: p.completedCount,
      };
      map[p.partnerId] = liveInfo;
      map[p.displayName] = liveInfo;
    }
    return map;
  }, [approvedPartners]);

  const reviewedBookingIds = useMemo(
    () => new Set(seekerReviews.map((r) => r.bookingId)),
    [seekerReviews]
  );

  const slotsByPartnerMap = useMemo(() => {
    const map: Record<string, PartnerAvailabilitySlotRecord[]> = {};
    for (const s of openAvailabilitySlots) {
      if (!map[s.partnerId]) map[s.partnerId] = [];
      map[s.partnerId].push(s);
    }
    return map;
  }, [openAvailabilitySlots]);

  const reviewsCountByPartner = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of publishedReviews) {
      map[r.partnerId] = (map[r.partnerId] || 0) + 1;
    }
    return map;
  }, [publishedReviews]);

  // Unified experience list: Live Approved Partner experiences + Curated NCR experiences
  // Leads strictly with Experience, Goals & Hobbies — NEVER partner profile photos before acceptance.
  const unifiedPartners: UnifiedPartnerCardItem[] = useMemo(() => {
    const discoveryCoreCats = getDiscoveryCoreCategories(discoveryCategory);

    const liveItems: UnifiedPartnerCardItem[] = approvedPartners
      .filter((p) => {
        if (selectedCity !== "all" && p.city !== selectedCity) return false;
        if (womenOnlyFilter && !p.womenOnlyEligible) return false;
        return true;
      })
      .map((p) => {
        const matchedDiscoveryCat =
          discoveryCoreCats.length > 0
            ? discoveryCoreCats.find((c) => p.categoryIds?.includes(c))
            : undefined;
        const matchedAct = (
          matchedDiscoveryCat ||
          p.categoryIds?.[0] ||
          "running"
        ) as FoundingActivityId;
        const templateExp =
          COMPANIONS.find((c) => c.act === matchedAct && c.city === p.city) ||
          COMPANIONS.find((c) => c.act === matchedAct) ||
          COMPANIONS[0];
        const partnerSlots = slotsByPartnerMap[p.partnerId] || [];
        const openCount = partnerSlots.length;
        const matchingSlotKeys = Array.from(
          new Set(
            partnerSlots.flatMap((s) => inferSlotKeysFromTime(s.startTime, s.dayOfWeek))
          )
        );
        const expTitle =
          p.activities.length > 0
            ? p.activities.slice(0, 2).join(" & ")
            : templateExp.experienceTitle;

        const rateRange = getPartnerRateRange(p);
        const specificRates = matchedDiscoveryCat
          ? getPartnerRatesForCategory(p, matchedDiscoveryCat)
          : rateRange.hasVaryingInterestRates
          ? {
              pricing30mInr: rateRange.min30m,
              pricing1hInr: rateRange.min1h,
              pricing2hInr: rateRange.min2h,
              pricing3hInr: rateRange.min3h,
            }
          : getPartnerRatesForCategory(p, matchedAct);

        const displayPrice = getTierPriceForMinutes(
          specificRates,
          durationKeyToMinutes(selectedDuration)
        );

        return {
          kind: "live" as const,
          key: `live:${p.partnerId}`,
          name: p.displayName,
          experienceTitle: expTitle,
          subtitle: templateExp.categoryLabel || p.activities[0] || "Verified Experience",
          city: p.city,
          hub: p.hubs[0] || p.city,
          hubs: p.hubs,
          slotKey: matchingSlotKeys[0],
          matchingSlotKeys,
          slotLabel:
            openCount > 0 ? `${openCount} live slot(s) open` : "Flexible public meetup",
          rating: p.ratingAvg || 5.0,
          reviewCount: p.reviewCount || reviewsCountByPartner[p.partnerId] || 0,
          completedCount: p.completedCount || 0,
          bio:
            p.bio ||
            "Structured public-venue experience led by a Govt-ID verified hangout host.",
          goals:
            p.bio ||
            templateExp.goals ||
            "Goal-oriented public meetup matched on shared interests & hobbies.",
          skills: p.skills?.length ? p.skills : p.activities,
          openSlots: openCount,
          priceInr: displayPrice,
          rates: specificRates,
          hasVaryingRates: !matchedDiscoveryCat && rateRange.hasVaryingInterestRates,
          interestRateTags: rateRange.entries.map((entry) => ({
            categoryId: entry.categoryId,
            label: entry.label,
            hourlyInr: entry.rates.pricing1hInr,
          })),
          experiencePhotoUrl: templateExp.interestPhoto,
          womenOnlyEligible: p.womenOnlyEligible,
          act: matchedAct,
          partnerRecord: p,
        };
      });

    const livePartnerNames = new Set(
      approvedPartners.map((p) => p.displayName.trim().toLowerCase())
    );

    const curatedItems: UnifiedPartnerCardItem[] = COMPANIONS.filter((c) => {
      if (selectedCity !== "all" && c.city !== selectedCity) return false;
      const cardName = (womenOnlyFilter ? c.womenCaptainName : c.name).trim().toLowerCase();
      if (
        livePartnerNames.has(cardName) ||
        livePartnerNames.has(c.name.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    }).map((c) => {
      const displayName = womenOnlyFilter ? c.womenCaptainName : c.name;
      const primaryHub = c.location.split(",")[0] || c.city;
      const cardPrice = getTierPriceForMinutes(
        c.rates,
        durationKeyToMinutes(selectedDuration)
      );
      return {
        kind: "curated" as const,
        key: `curated:${c.id}`,
        name: displayName,
        experienceTitle: c.experienceTitle,
        subtitle: c.categoryLabel,
        city: c.city,
        hub: primaryHub,
        hubs: [primaryHub, c.city],
        slotKey: c.slotKey,
        matchingSlotKeys: [c.slotKey],
        slotLabel: c.slotLabel,
        rating: c.rating,
        reviewCount: getCuratedPartnerReviews(c.id).length,
        completedCount: 18,
        bio: c.vibeText,
        goals: c.goals,
        skills: c.hobbies,
        openSlots: 2,
        priceInr: cardPrice,
        rates: c.rates,
        experiencePhotoUrl: c.interestPhoto,
        womenOnlyEligible: true,
        act: c.act,
        companion: c,
      };
    });

    return [...liveItems, ...curatedItems];
  }, [
    approvedPartners,
    slotsByPartnerMap,
    reviewsCountByPartner,
    selectedCity,
    womenOnlyFilter,
    selectedDuration,
    discoveryCategory,
  ]);

  const switchSeekerTab = (tab: SeekerPrimaryTab, targetBookingId?: string) => {
    audio.playPageTransition();
    if (targetBookingId) setBlueLightBookingId(targetBookingId);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const launchBookingModal = (
    companion: CompanionProfile,
    womenOnlyPref = womenOnlyFilter,
    prefs?: SeekerPickerPreferences | null
  ) => {
    const chosenHub =
      prefs?.hub && prefs.hub !== "all"
        ? prefs.hub
        : selectedHub !== "all"
        ? selectedHub
        : null;
    const chosenSlotId =
      prefs?.slotFilter && prefs.slotFilter !== "all"
        ? prefs.slotFilter
        : selectedTimeSlot !== "all"
        ? selectedTimeSlot
        : companion.slotKey;
    const chosenSlotMeta =
      SEEKER_TIME_SLOTS.find((s) => s.id === chosenSlotId) || SEEKER_TIME_SLOTS[0];

    const chosenDurationKey = prefs?.durationKey || selectedDuration;
    const analyticsPrice = getTierFromRates(companion.rates, chosenDurationKey);

    setBookingCompanion(companion);
    setBookingDuration(chosenDurationKey);
    setBookingLocation(chosenHub ? `${chosenHub}, ${companion.city}` : companion.location);
    setBookingTime(
      chosenSlotId !== "all" ? chosenSlotMeta.shortLabel : companion.slotLabel
    );
    setBookingStartHour(chosenSlotMeta.defaultStartHour);
    setBookingWomenOnly(womenOnlyPref);
    setWomenOnlyConfirmed(womenOnlyPref && userProfile?.gender === "female");
    setBookingError(null);
    setBookingDate(chosenSlotMeta.defaultDayLabel);
    setBookingSuccess(false);
    setIsDispatching(false);
    setActiveBookingId(null);
    setActiveHappyKeyPin(null);
    analytics.trackBookingClick(companion.name, companion.location, analyticsPrice);
  };

  const handleRequestSelectedPartner = (item: UnifiedPartnerCardItem | null) => {
    if (!item) return;
    audio.playClick();
    if (item.kind === "live") {
      const matchedAct = item.act || "running";
      const templateExp =
        COMPANIONS.find((c) => c.act === matchedAct && c.city === item.city) ||
        COMPANIONS.find((c) => c.act === matchedAct) ||
        COMPANIONS[0];
      setPickerExperience({
        ...templateExp,
        id: `live_exp_${item.partnerRecord.partnerId}`,
        experienceTitle: item.experienceTitle,
        categoryLabel: item.subtitle,
        city: item.city,
        location: `${item.hub}, ${item.city}`,
        goals: item.goals,
        hobbies: item.skills.length > 0 ? item.skills : templateExp.hobbies,
        vibeText: item.bio,
        slotLabel: item.slotLabel,
      });
      return;
    }
    setPickerExperience(item.companion);
  };

  const handleBookSelectedCuratedPartner = (
    companion: CompanionProfile,
    womenOnlyPreferred: boolean,
    prefs?: SeekerPickerPreferences
  ) => {
    setPickerExperience(null);
    if (!firebaseUser || !userProfile) {
      setPendingBookingPartner(null);
      setPendingPartnerDraft(null);
      setPendingBookingCompanion(companion);
      setPendingWomenOnlyOverride(womenOnlyPreferred);
      setPendingCuratedPrefs(prefs || null);
      setAuthInitialMode("signup");
      setAuthDefaultRole("seeker");
      setAuthModalOpen(true);
      return;
    }
    launchBookingModal(companion, womenOnlyPreferred, prefs);
  };

  const handleConfirmBooking = async () => {
    if (!bookingCompanion || !firebaseUser || !userProfile) return;
    if (bookingWomenOnly && userProfile.gender !== "female") {
      audio.playToggle();
      setBookingError(
        "Women-Only preference is for female attendees only. Switch to Standard Open to book any partner."
      );
      return;
    }
    if (bookingWomenOnly && !womenOnlyConfirmed) {
      audio.playToggle();
      setBookingError("Please confirm Women-Only preference below or switch to Standard Open.");
      return;
    }

    setBookingError(null);
    setBookingSubmitting(true);
    audio.playClick();

    try {
      let assignedPartnerUid = `platform_partner_${normalizeDocId(bookingCompanion.id)}`;
      let assignedPartnerName = bookingWomenOnly
        ? bookingCompanion.womenCaptainName
        : bookingCompanion.name;

      try {
        const partnerQuery = query(
          collection(db, "partners"),
          where("kycStatus", "==", "verified")
        );
        const snap = await getDocs(partnerQuery);
        const matchedPartner = snap.docs
          .map((d) => d.data() as PartnerRecord)
          .find(
            (p) =>
              p.active &&
              p.activityCategory === bookingCompanion.act &&
              p.city === bookingCompanion.city &&
              (!bookingWomenOnly || p.womenOnlyEligible)
          );
        if (matchedPartner) {
          assignedPartnerUid = matchedPartner.ownerUid;
          assignedPartnerName = matchedPartner.displayName;
        }
      } catch {
        // fallback cleanly to curated platform partner ID
      }

      if (matchedLivePartnerForBooking) {
        assignedPartnerUid = matchedLivePartnerForBooking.uid;
        assignedPartnerName = matchedLivePartnerForBooking.displayName;
      }

      const created = await createBookingRecord({
        seekerUid: firebaseUser.uid,
        seekerName: userProfile.name,
        seekerPhone: userProfile.phone,
        seekerEmail: userProfile.email,
        seekerGender: userProfile.gender,
        partnerId: matchedLivePartnerForBooking?.partnerId || bookingCompanion.id,
        partnerUid: assignedPartnerUid,
        partnerName: assignedPartnerName,
        activityId: bookingCompanion.act,
        experienceTitle: bookingCompanion.experienceTitle,
        venue: bookingLocation || bookingCompanion.location,
        dayLabel: bookingDate,
        startHour: bookingStartHour,
        slotLabel: bookingTime,
        durationKey: bookingDuration,
        customPriceInr: customBookingModalPriceInr,
        isFirstFree: false,
        womenOnly: bookingWomenOnly,
        womenOnlyConfirmed: bookingWomenOnly ? womenOnlyConfirmed : false,
      });

      setActiveBookingId(created.bookingId);
      setActiveHappyKeyPin(created.happyKeyPin);
      setActiveCreatedBooking(created);

      const finalVenue = bookingLocation || bookingCompanion.location;
      const hireSummary = `${userProfile.name} (+91 ${userProfile.phone}) wants to hire ${assignedPartnerName} for ${bookingCompanion.experienceTitle} (${bookingCompanion.categoryLabel}) | Time: ${bookingDate} at ${bookingStartHour} (${created.durationLabel} · ₹${created.chargedPriceInr}) | Location: ${finalVenue}`;

      fetch("/api/submit-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: userProfile.name,
          email: userProfile.email,
          phone: userProfile.phone,
          city: bookingCompanion.city,
          location_area: finalVenue,
          free_time: `${bookingDate} at ${bookingStartHour} (${created.durationLabel})`,
          interests: hireSummary,
          join_as: "seeker_booking",
          form_type: `Automated Booking Request (${created.bookingId})`,
          seeker_name: userProfile.name,
          partner_name: assignedPartnerName,
          activity: bookingCompanion.experienceTitle,
          time_period: `${bookingDate} · ${bookingStartHour} · ${created.durationLabel}`,
          location: finalVenue,
          price_inr: `₹${created.chargedPriceInr}`,
          notification_email: "happyhangouts.life@gmail.com",
          notification_phone: "7217813236",
        }),
      }).catch(() => {});

      submitToGoogleSheets({
        name: userProfile.name,
        email: userProfile.email,
        phone: userProfile.phone,
        city: bookingCompanion.city,
        location_area: finalVenue,
        free_time: `${bookingDate} at ${bookingStartHour} (${created.durationLabel})`,
        interests: hireSummary,
        join_as: "seeker_booking",
        form_type: `Booking Request (${created.bookingId})`,
      }).catch(() => {});

      audio.playSuccess();
      setIsDispatching(true);
      analytics.trackBookingClick(bookingCompanion.name, finalVenue, created.chargedPriceInr);
    } catch (err: any) {
      setBookingError(err?.message || "Could not submit your booking request. Please try again.");
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleProposalDecision = async (
    req: BookingRequestRecord,
    decision: "approve" | "cancel"
  ) => {
    setPassNotice(null);
    setBusyPassId(req.requestId);
    audio.playClick();
    try {
      await respondToProposalBySeeker({ request: req, decision });
      audio.playSuccess();
      if (decision === "approve") {
        setPassNotice(`Terms approved for ${req.activityTitle}. Complete checkout to confirm.`);
        setCheckoutRequest({ ...req, status: "PAYMENT_PENDING" });
      } else {
        setPassNotice(`Request ${req.requestId} cancelled and held slot released.`);
      }
    } catch (err: any) {
      setPassNotice(err?.message || "Could not update request.");
    } finally {
      setBusyPassId(null);
    }
  };

  const handleAutoAcceptBooking = async (b: BookingRecord) => {
    if (!userProfile) return;
    setPassNotice(null);
    setBusyPassId(b.bookingId);
    audio.playClick();
    try {
      await selfTestAutoAcceptBooking({
        booking: b,
        actorName: userProfile.name,
      });
      audio.playSuccess();
      setDetailsBooking(null);
      setPassNotice(
        `Booking accepted! Open Blue Light below to reveal your Happy Key code.`
      );
      switchSeekerTab("bluelight", b.bookingId);
    } catch (err: any) {
      setPassNotice(err?.message || "Could not auto-accept booking.");
    } finally {
      setBusyPassId(null);
    }
  };

  const handleAutoAcceptRequest = async (req: BookingRequestRecord) => {
    if (!userProfile) return;
    setPassNotice(null);
    setBusyPassId(req.requestId);
    audio.playClick();
    try {
      const { bookingId } = await selfTestAutoConfirmBookingRequest({
        request: req,
        partnerName: partnerNameById[req.partnerId] || "Verified Partner",
        seekerProfile: userProfile,
      });
      audio.playSuccess();
      setPassNotice(
        `Request confirmed & Happy Key session initialized! Enter the peer code on Blue Light.`
      );
      switchSeekerTab("bluelight", bookingId);
    } catch (err: any) {
      setPassNotice(err?.message || "Could not auto-accept booking request.");
    } finally {
      setBusyPassId(null);
    }
  };

  const handleCancelBooking = async (b: BookingRecord) => {
    setPassNotice(null);
    audio.playClick();
    if (b.status === "checked_in") {
      setPassNotice("You can't cancel within the last hour — this hangout is already active.");
      return;
    }
    setBusyPassId(b.bookingId);
    try {
      if (b.status === "CONFIRMED" && b.paymentId) {
        await requestBookingRefundBySeeker({
          booking: b,
          reason: "Cancelled by Seeker (>= 1hr prior)",
        });
        setPassNotice(`Booking ${b.bookingId} cancelled. Slot reopened & refund queued.`);
      } else {
        await updateBookingStatus(b.bookingId, "cancelled", "Cancelled by seeker >= 1hr prior");
        setPassNotice(`Booking ${b.bookingId} cancelled cleanly.`);
      }
      audio.playSuccess();
    } catch (err: any) {
      setPassNotice(err?.message || "Could not cancel booking.");
    } finally {
      setBusyPassId(null);
    }
  };

  const getAdvanceCutoffLabel = (startLabel: string) => {
    const map: Record<string, string> = {
      "6:30 AM": "4:30 AM (or night before)",
      "7:30 AM": "5:30 AM (or night before)",
      "5:00 PM": "3:00 PM latest",
      "6:30 PM": "4:30 PM latest",
      "7:30 PM": "5:30 PM latest",
    };
    return map[startLabel] || "at least 2 hours before";
  };

  const triggerBoom = (message?: string) => {
    audio.playSuccess();
    if (message) setPassNotice(message);
  };

  const liveSessions = hangoutSessions.filter(
    (s) =>
      s.blueLightActive ||
      s.status === "ACTIVE_BLUE_LIGHT" ||
      s.status === "END_REQUESTED"
  );

  const upcomingBooking = useMemo(() => {
    if (liveSessions.length > 0) {
      const liveMatch = seekerBookings.find(
        (b) => b.bookingId === liveSessions[0].bookingId
      );
      if (liveMatch) return liveMatch;
    }
    return (
      seekerBookings.find(
        (b) =>
          !isBookingCancelledOrClosed(b.status) &&
          b.status !== "COMPLETED" &&
          b.status !== "completed"
      ) || null
    );
  }, [seekerBookings, liveSessions]);

  const upcomingSession = upcomingBooking
    ? hangoutSessions.find((s) => s.bookingId === upcomingBooking.bookingId) || null
    : null;

  const pendingRequest = useMemo(
    () =>
      seekerRequests.find(
        (r) =>
          r.status !== "CONFIRMED" &&
          r.status !== "CANCELLED" &&
          r.status !== "PARTNER_DECLINED" &&
          r.status !== "EXPIRED"
      ) || null,
    [seekerRequests]
  );

  const activeBookingsAndReqsCount =
    seekerBookings.filter(
      (b) =>
        !isBookingCancelledOrClosed(b.status) &&
        b.status !== "COMPLETED" &&
        b.status !== "completed"
    ).length +
    seekerRequests.filter(
      (r) =>
        r.status !== "CONFIRMED" &&
        r.status !== "CANCELLED" &&
        r.status !== "PARTNER_DECLINED" &&
        r.status !== "EXPIRED"
    ).length;

  const buildChatContextForRequest = (req: BookingRequestRecord): HangoutChatContext => {
    const pName = partnerNameById[req.partnerId] || req.partnerId;
    const pInfo = partnerInfoByKey[req.partnerId] || partnerInfoByKey[pName];
    return {
      threadId: getCanonicalChatThreadId({ requestId: req.requestId }),
      seekerUid: req.seekerUid,
      partnerUid: req.partnerUid,
      seekerName: userProfile?.name || "Seeker",
      partnerName: pName,
      activityTitle: req.activityTitle,
      venue: req.proposedAltLocation || req.location,
      scheduleLabel: `${req.proposedAltDate || req.requestedDate} · ${
        req.proposedAltTime || req.requestedStartTime
      }`,
      statusLabel:
        req.status === "PARTNER_ACCEPTED"
          ? "Partner Accepted · Chat & Plan Meetup"
          : `Request ${req.status.replace(/_/g, " ")}`,
      viewerRole: "seeker",
      actorName: userProfile?.name || "Seeker",
      partnerInfo: pInfo || {
        name: pName,
        photoUrl: partnerPhotoByKey[req.partnerId] || partnerPhotoByKey[pName],
        hubs: [req.proposedAltLocation || req.location],
      },
    };
  };

  const buildChatContextForBooking = (b: BookingRecord): HangoutChatContext => {
    const pInfo = partnerInfoByKey[b.partnerId] || partnerInfoByKey[b.partnerName];
    return {
      threadId: getCanonicalChatThreadId({
        requestId: b.requestId,
        bookingId: b.bookingId,
      }),
      seekerUid: b.seekerUid,
      partnerUid: b.partnerUid,
      seekerName: userProfile?.name || b.seekerName || "Seeker",
      partnerName: b.partnerName,
      activityTitle: b.experienceTitle,
      venue: b.venue,
      scheduleLabel: `${b.dayLabel} · ${b.startHour}`,
      statusLabel:
        b.status === "checked_in"
          ? "Blue Light Active · Live Chat"
          : `Accepted & Confirmed · Chat & Plan`,
      viewerRole: "seeker",
      actorName: userProfile?.name || b.seekerName || "Seeker",
      partnerInfo: pInfo || {
        name: b.partnerName,
        photoUrl: partnerPhotoByKey[b.partnerId] || partnerPhotoByKey[b.partnerName],
        hubs: [b.venue],
      },
    };
  };

  const openChatForRequest = (req: BookingRequestRecord) => {
    if (!firebaseUser) return;
    setAcceptedChatBanner(null);
    setActiveChat(buildChatContextForRequest(req));
  };

  const openChatForBooking = (b: BookingRecord) => {
    if (!firebaseUser) return;
    setAcceptedChatBanner(null);
    setActiveChat(buildChatContextForBooking(b));
  };

  const seekerMessageThreads = useMemo<HangoutMessageThreadItem[]>(() => {
    const chatByTid: Record<string, HangoutChatThreadRecord> = {};
    for (const c of seekerChats) chatByTid[c.threadId] = c;

    const map = new Map<string, HangoutMessageThreadItem>();
    for (const r of seekerRequests) {
      if (
        !isPartnerPhotoUnlocked(r.status) ||
        ["CANCELLED", "PARTNER_DECLINED", "EXPIRED", "CONFIRMED"].includes(r.status)
      ) {
        continue;
      }
      const tid = getCanonicalChatThreadId({ requestId: r.requestId });
      const thread = chatByTid[tid];
      const pName = partnerNameById[r.partnerId] || thread?.partnerName || "Hangout Partner";
      const ts =
        thread?.lastMessageAtMs ||
        thread?.updatedAt?.toMillis?.() ||
        r.updatedAt?.toMillis?.() ||
        r.createdAt?.toMillis?.() ||
        0;
      map.set(tid, {
        key: tid,
        peerName: pName,
        peerPhotoUrl: partnerPhotoByKey[r.partnerId] || partnerPhotoByKey[pName],
        activityTitle: r.activityTitle,
        scheduleLabel: `${r.proposedAltDate || r.requestedDate} · ${
          r.proposedAltTime || r.requestedStartTime
        }`,
        venue: r.proposedAltLocation || r.location,
        statusLabel:
          r.status === "PARTNER_ACCEPTED"
            ? "Accepted · Plan Meetup"
            : r.status.replace(/_/g, " "),
        lastMessage: thread?.lastMessage,
        lastSenderName: thread?.lastSenderName,
        lastTimestampMs: ts,
        chatContext: buildChatContextForRequest(r),
      });
    }

    for (const b of seekerBookings) {
      if (isBookingCancelledOrClosed(b.status) || !isPartnerPhotoUnlocked(b.status)) {
        continue;
      }
      const tid = getCanonicalChatThreadId({
        requestId: b.requestId,
        bookingId: b.bookingId,
      });
      const thread = chatByTid[tid];
      const ts =
        thread?.lastMessageAtMs ||
        thread?.updatedAt?.toMillis?.() ||
        b.updatedAt?.toMillis?.() ||
        b.createdAt?.toMillis?.() ||
        0;
      map.set(tid, {
        key: tid,
        peerName: b.partnerName,
        peerPhotoUrl: partnerPhotoByKey[b.partnerId] || partnerPhotoByKey[b.partnerName],
        activityTitle: b.experienceTitle,
        scheduleLabel: `${b.dayLabel} · ${b.startHour}`,
        venue: b.venue,
        statusLabel:
          b.status === "COMPLETED" || b.status === "completed"
            ? "Completed"
            : b.status === "checked_in"
            ? "Blue Light Active"
            : "Accepted & Confirmed",
        lastMessage: thread?.lastMessage,
        lastSenderName: thread?.lastSenderName,
        lastTimestampMs: ts,
        chatContext: buildChatContextForBooking(b),
      });
    }

    for (const c of seekerChats) {
      if (map.has(c.threadId)) continue;
      const ts =
        c.lastMessageAtMs ||
        c.updatedAt?.toMillis?.() ||
        c.createdAt?.toMillis?.() ||
        0;
      map.set(c.threadId, {
        key: c.threadId,
        peerName: c.partnerName,
        peerPhotoUrl: partnerPhotoByKey[c.partnerName],
        activityTitle: c.activityTitle,
        statusLabel: "Hangout Chat",
        lastMessage: c.lastMessage,
        lastSenderName: c.lastSenderName,
        lastTimestampMs: ts,
        chatContext: {
          threadId: c.threadId,
          seekerUid: c.seekerUid,
          partnerUid: c.partnerUid,
          seekerName: c.seekerName,
          partnerName: c.partnerName,
          activityTitle: c.activityTitle,
          viewerRole: "seeker",
          actorName: userProfile?.name || c.seekerName,
          partnerInfo: partnerInfoByKey[c.partnerName],
        },
      });
    }

    return Array.from(map.values()).sort(
      (a, b) => b.lastTimestampMs - a.lastTimestampMs
    );
  }, [
    seekerChats,
    seekerRequests,
    seekerBookings,
    partnerNameById,
    partnerPhotoByKey,
    partnerInfoByKey,
    userProfile?.name,
  ]);

  // Real-time alert banner when a Partner accepts a request or booking while Seeker is browsing
  useEffect(() => {
    if (!firebaseUser) return;
    const unlockedReqs = seekerRequests.filter((r) =>
      ["PARTNER_ACCEPTED", "AWAITING_SEEKER_APPROVAL", "PAYMENT_PENDING"].includes(
        r.status
      )
    );
    const unlockedBookings = seekerBookings.filter(
      (b) => !isBookingCancelledOrClosed(b.status) && isPartnerPhotoUnlocked(b.status)
    );

    if (!acceptedHydratedRef.current) {
      unlockedReqs.forEach((r) => knownAcceptedIdsRef.current.add(r.requestId));
      unlockedBookings.forEach((b) => knownAcceptedIdsRef.current.add(b.bookingId));
      acceptedHydratedRef.current = true;
      return;
    }

    const freshReq = unlockedReqs.find(
      (r) => !knownAcceptedIdsRef.current.has(r.requestId)
    );
    if (freshReq) {
      knownAcceptedIdsRef.current.add(freshReq.requestId);
      const pName = partnerNameById[freshReq.partnerId] || "Your Partner";
      setAcceptedChatBanner({
        title: `${pName} accepted your hangout request!`,
        subtitle: `Photo unlocked & live chat is now open for ${freshReq.activityTitle}. Message to plan your meetup.`,
        ctx: buildChatContextForRequest(freshReq),
      });
      audio.playSuccess();
      return;
    }

    const freshBooking = unlockedBookings.find(
      (b) => !knownAcceptedIdsRef.current.has(b.bookingId)
    );
    if (freshBooking) {
      knownAcceptedIdsRef.current.add(freshBooking.bookingId);
      setAcceptedChatBanner({
        title: `${freshBooking.partnerName} accepted your hangout!`,
        subtitle: `Live chat is open for ${freshBooking.experienceTitle} (${freshBooking.dayLabel}).`,
        ctx: buildChatContextForBooking(freshBooking),
      });
      audio.playSuccess();
    }
  }, [firebaseUser, seekerRequests, seekerBookings, partnerNameById]);

  const sharedOverlays = (
    <>
      <AuthBookingGateModal
        isOpen={authModalOpen}
        pendingExperience={pendingBookingCompanion || pickerExperience}
        pendingPartner={pendingBookingPartner}
        initialMode={authInitialMode}
        defaultRole={authDefaultRole}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingBookingCompanion(null);
          setPendingBookingPartner(null);
          setPendingPartnerDraft(null);
        }}
        onAuthenticatedReady={() => {
          setAuthModalOpen(false);
          if (pendingBookingPartner) {
            const partnerTarget = pendingBookingPartner;
            const draftTarget = pendingPartnerDraft;
            setPendingBookingPartner(null);
            setPendingPartnerDraft(null);
            setPendingBookingCompanion(null);
            setActivePartnerDraft(draftTarget);
            setSelectedLivePartner(partnerTarget);
            return;
          }
          if (pendingBookingCompanion) {
            const target = pendingBookingCompanion;
            const womenPref = pendingWomenOnlyOverride;
            const prefsTarget = pendingCuratedPrefs;
            setPendingBookingCompanion(null);
            setPendingWomenOnlyOverride(false);
            setPendingCuratedPrefs(null);
            launchBookingModal(target, womenPref, prefsTarget);
          }
        }}
      />

      <AdminPortal
        isOpen={adminOpen}
        onClose={() => setAdminOpen(false)}
        onOpenAuth={() => {
          setPendingBookingCompanion(null);
          setPendingBookingPartner(null);
          setAuthInitialMode("signin");
          setAuthModalOpen(true);
        }}
      />

      <HangoutMessagesDrawer
        isOpen={messagesDrawerOpen}
        viewerRole="seeker"
        threads={seekerMessageThreads}
        onSelectThread={(ctx) => setActiveChat(ctx)}
        onClose={() => setMessagesDrawerOpen(false)}
      />

      <HangoutChatDrawer
        chat={activeChat}
        currentUid={firebaseUser?.uid || ""}
        onClose={() => setActiveChat(null)}
      />
    </>
  );

  const activeGuardianSos = useMemo(
    () =>
      guardianDispatches.filter(
        (d) => d.status === "ACTIVE" || d.status === "RESPONDING"
      ),
    [guardianDispatches]
  );

  const guardianSosBanner =
    activeGuardianSos.length > 0 ? (
      <div className="bg-rose-600 text-white border-b border-rose-500">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <ShieldAlert className="w-5 h-5 text-white animate-pulse shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold truncate">
                Blue Light Guardian SOS Nearby ({activeGuardianSos.length} active) ·{" "}
                {activeGuardianSos[0].reporterName}
              </p>
              <p className="text-[11px] text-rose-100 truncate">
                {activeGuardianSos[0].venue} ({activeGuardianSos[0].city}) — Live location &amp; contact shared
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              audio.playBeacon();
              switchMode("partner");
            }}
            className="min-h-[36px] px-4 py-1.5 rounded-full bg-white hover:bg-rose-50 text-rose-700 text-xs font-extrabold cursor-pointer shrink-0"
          >
            Open Guardians Radar →
          </button>
        </div>
      </div>
    ) : null;

  return (
    <>
      <AnimatePresence mode="wait">
        {activeMode === "gateway" ? (
          <motion.div
            key="app-mode-gateway"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {guardianSosBanner}
            <RoleGatewayScreen
              isSignedIn={Boolean(firebaseUser)}
              isAdmin={isAdmin}
              userProfile={userProfile}
              onSelectSeeker={() => switchMode("seeker")}
              onSelectPartner={() => switchMode("partner")}
              onOpenSignIn={() => {
                setPendingBookingCompanion(null);
                setPendingBookingPartner(null);
                setAuthInitialMode("signin");
                setAuthModalOpen(true);
              }}
              onOpenAdmin={() => setAdminOpen(true)}
            />
          </motion.div>
        ) : activeMode === "partner" ? (
          <motion.div
            key="app-mode-partner"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <PartnerPortal
              isOpen={true}
              embedded={true}
              backLabel="Switch Role"
              onClose={() => switchMode("gateway")}
              onOpenAdmin={isAdmin ? () => setAdminOpen(true) : undefined}
              onOpenAuth={() => {
                setPendingBookingCompanion(null);
                setPendingBookingPartner(null);
                setAuthInitialMode("signup");
                setAuthDefaultRole("partner");
                setAuthModalOpen(true);
              }}
            />
          </motion.div>
        ) : (
          <motion.div
            key="app-mode-seeker"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="min-h-screen flex flex-col font-body bg-[#F9FBFF] text-[#0B1230] selection:bg-[#3DAAFC]/25 selection:text-[#011C92] overflow-x-hidden pb-[74px] md:pb-0"
          >
            {/* 1. CLEAN MOBILE-FIRST APP TOP BAR + 3-ZONE DESKTOP NAVIGATION */}
            <header id="top" className="sticky top-0 z-40 bg-[#011C92] text-white border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => switchSeekerTab("home")}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer text-left"
          >
            <img
              src="/assets/aistudio/Happy_Hangouts_Logo_1d102f6e.jpg"
              alt="Happy Hangouts"
              className="w-8 h-8 rounded-lg object-cover border border-white/25"
            />
            <span className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap">
              Happy Hangouts
            </span>
          </button>

          <nav
            aria-label="Primary Desktop Navigation"
            className="hidden md:flex items-center gap-5 text-xs font-bold text-white/80 whitespace-nowrap shrink-0"
          >
            <button
              type="button"
              onClick={() => switchSeekerTab("home")}
              className={`relative inline-flex items-center gap-1.5 py-2 cursor-pointer transition-colors ${
                activeTab === "home" ? "text-white" : "hover:text-white"
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
              {activeTab === "home" && (
                <motion.span
                  layoutId="seekerDesktopTabIndicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[#FFC83D]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => switchSeekerTab("bookings")}
              className={`relative inline-flex items-center gap-1.5 py-2 cursor-pointer transition-colors ${
                activeTab === "bookings" ? "text-white" : "hover:text-white"
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>Your Bookings</span>
              {activeBookingsAndReqsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#FFC83D] text-[#0B1230] text-[10px] font-extrabold tabular-nums">
                  {activeBookingsAndReqsCount}
                </span>
              )}
              {activeTab === "bookings" && (
                <motion.span
                  layoutId="seekerDesktopTabIndicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[#FFC83D]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => switchSeekerTab("bluelight")}
              className={`relative inline-flex items-center gap-1.5 py-2 cursor-pointer transition-colors ${
                activeTab === "bluelight" ? "text-[#3DAAFC]" : "hover:text-white"
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-[#3DAAFC]" />
              <span>Blue Light</span>
              {liveSessions.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-[#3DAAFC] animate-pulse" />
              )}
              {activeTab === "bluelight" && (
                <motion.span
                  layoutId="seekerDesktopTabIndicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[#3DAAFC]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                audio.playClick();
                setMessagesDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 py-2 cursor-pointer transition-colors hover:text-white"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#19C37D]" />
              <span>Messages</span>
              {seekerMessageThreads.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#19C37D] text-[#0B1230] text-[10px] font-extrabold tabular-nums">
                  {seekerMessageThreads.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => switchSeekerTab("profile")}
              className={`relative inline-flex items-center gap-1.5 py-2 cursor-pointer transition-colors ${
                activeTab === "profile" ? "text-white" : "hover:text-white"
              }`}
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Profile</span>
              {activeTab === "profile" && (
                <motion.span
                  layoutId="seekerDesktopTabIndicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[#FFC83D]"
                />
              )}
            </button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => switchMode("gateway")}
              className="px-3 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              Switch Role
            </motion.button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {firebaseUser && (
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setMessagesDrawerOpen(true);
                }}
                aria-label="Open Hangout Messages"
                className="md:hidden relative min-h-[38px] px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#19C37D]" />
                <span>Chat</span>
                {seekerMessageThreads.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#19C37D] text-[#0B1230] text-[9px] font-extrabold tabular-nums">
                    {seekerMessageThreads.length}
                  </span>
                )}
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setAdminOpen(true);
                }}
                className="inline-flex min-h-[38px] sm:min-h-[36px] px-3 py-1.5 rounded-full bg-[#FFC83D] text-[#0B1230] text-xs font-extrabold cursor-pointer whitespace-nowrap items-center gap-1"
              >
                <LayoutDashboard className="w-3.5 h-3.5 sm:hidden" />
                <span>Admin</span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  if (!firebaseUser) {
                    setPendingBookingCompanion(null);
                    setAuthInitialMode("signin");
                    setAuthModalOpen(true);
                  } else {
                    setAccountMenuOpen((prev) => !prev);
                  }
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white text-[#0B1230] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
              >
                <UserIcon className="w-3.5 h-3.5 text-[#0A2EB8]" />
                <span className="max-w-[90px] truncate">
                  {firebaseUser ? userProfile?.name?.split(" ")[0] || "Account" : "Sign In"}
                </span>
              </button>

              <AnimatePresence>
                {accountMenuOpen && firebaseUser && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 mt-2 w-56 bg-white border border-[#0B1230]/12 rounded-2xl shadow-xl p-1.5 z-50 text-xs text-[#0B1230]"
                  >
                    <div className="px-3 py-2 border-b border-[#0B1230]/8">
                      <p className="font-bold truncate">{userProfile?.name || firebaseUser.email}</p>
                      <p className="text-[11px] text-[#475569] truncate">
                        {isAdmin
                          ? "Platform Admin"
                          : userProfile?.role === "partner"
                          ? "Hangout Partner"
                          : "Hangout Seeker"}{" "}
                        · {userProfile?.bluePoints || 0} Blue Points
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        switchSeekerTab("profile");
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F3F7FF] font-medium flex items-center gap-2 mt-1 cursor-pointer"
                    >
                      <UserIcon className="w-3.5 h-3.5 text-[#0A2EB8]" />
                      <span>My Profile &amp; KYC</span>
                    </button>
                    <Link
                      to="/seeker"
                      onClick={() => setAccountMenuOpen(false)}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F3F7FF] font-medium flex items-center gap-2"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#0A2EB8]" />
                      <span>Seeker Workspace</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => switchMode("gateway")}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F3F7FF] font-medium flex items-center gap-2 cursor-pointer"
                    >
                      <Briefcase className="w-3.5 h-3.5 text-[#0A2EB8]" />
                      <span>Switch Role (Seeker / Partner)</span>
                    </button>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        onClick={() => setAccountMenuOpen(false)}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F3F7FF] font-semibold text-[#0A2EB8] flex items-center gap-2"
                      >
                        <LayoutDashboard className="w-3.5 h-3.5" />
                        <span>Admin Console</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        setAccountMenuOpen(false);
                        await logout();
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-rose-50 text-rose-700 font-medium flex items-center gap-2 cursor-pointer border-t border-[#0B1230]/8 mt-1"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      {guardianSosBanner}

      {acceptedChatBanner && (
        <div className="bg-emerald-600 text-white border-b border-emerald-500">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <MessageCircle className="w-5 h-5 text-[#FFC83D] shrink-0 mt-0.5 sm:mt-0" />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold truncate">
                  {acceptedChatBanner.title}
                </p>
                <p className="text-[11px] text-white/90 truncate">
                  {acceptedChatBanner.subtitle}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  const ctx = acceptedChatBanner.ctx;
                  setAcceptedChatBanner(null);
                  setActiveChat(ctx);
                }}
                className="min-h-[36px] px-4 py-1.5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] text-xs font-extrabold cursor-pointer"
              >
                Open Chat &amp; Plan
              </button>
              <button
                type="button"
                onClick={() => setAcceptedChatBanner(null)}
                aria-label="Dismiss notification"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. 4-TAB HANGOUT SEEKER CONTENT */}
      <main className="flex-1">
        <AnimatePresence mode="wait">
        {activeTab === "home" && (
          <motion.div
            key="seeker-tab-home"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
          <SeekerHomeTab
            userProfile={userProfile}
            isSignedIn={Boolean(firebaseUser)}
            avatarPhotoUrl={firebaseUser?.photoURL}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            discoveryCategory={discoveryCategory}
            onDiscoveryCategoryChange={setDiscoveryCategory}
            selectedCity={selectedCity}
            onCityChange={(city) => {
              setSelectedCity(city);
              setSelectedHub("all");
            }}
            selectedHub={selectedHub}
            onHubChange={setSelectedHub}
            selectedTimeSlot={selectedTimeSlot}
            onTimeSlotChange={setSelectedTimeSlot}
            selectedDuration={selectedDuration}
            onDurationChange={setSelectedDuration}
            womenOnlyFilter={womenOnlyFilter}
            onWomenOnlyToggle={() => setWomenOnlyFilter((prev) => !prev)}
            partners={unifiedPartners}
            upcomingBooking={upcomingBooking}
            upcomingSession={upcomingSession}
            pendingRequest={pendingRequest}
            notifications={seekerNotifications}
            reportedIds={reportedIds}
            partnerNameById={partnerNameById}
            partnerPhotoByKey={partnerPhotoByKey}
            onSelectPartner={(item) => handleRequestSelectedPartner(item)}
            onReportCuratedPartner={(comp) => setReportTarget(comp)}
            onOpenRequestChat={openChatForRequest}
            onOpenBookingChat={openChatForBooking}
            onGoToBookings={() => switchSeekerTab("bookings")}
            onGoToBlueLight={(bookingId) => switchSeekerTab("bluelight", bookingId)}
            onGoToProfile={() => switchSeekerTab("profile")}
            onOpenSignIn={() => {
              setPendingBookingCompanion(null);
              setAuthInitialMode("signin");
              setAuthModalOpen(true);
            }}
          />
          </motion.div>
        )}

        {activeTab === "bookings" && (
          <motion.div
            key="seeker-tab-bookings"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
          <SeekerBookingsTab
            isSignedIn={Boolean(firebaseUser)}
            bookings={seekerBookings}
            requests={seekerRequests}
            hangoutSessions={hangoutSessions}
            partnerNameById={partnerNameById}
            partnerPhotoByKey={partnerPhotoByKey}
            partnerInfoByKey={partnerInfoByKey}
            reviewedBookingIds={reviewedBookingIds}
            busyId={busyPassId}
            noticeMsg={passNotice}
            onApproveRequest={(req) => handleProposalDecision(req, "approve")}
            onCancelRequest={(req) => handleProposalDecision(req, "cancel")}
            onPayRequest={(req) => setCheckoutRequest(req)}
            onOpenBookingDetails={(booking) => setDetailsBooking(booking)}
            onOpenBlueLight={(bookingId) => switchSeekerTab("bluelight", bookingId)}
            onReviewBooking={(booking) => setReviewBooking(booking)}
            onOpenRequestChat={openChatForRequest}
            onOpenBookingChat={openChatForBooking}
            onExploreHome={() => switchSeekerTab("home")}
            onOpenSignIn={() => {
              setPendingBookingCompanion(null);
              setAuthInitialMode("signin");
              setAuthModalOpen(true);
            }}
            canSelfTestAdmin={isAdmin}
            onAutoAcceptBooking={handleAutoAcceptBooking}
            onAutoAcceptRequest={handleAutoAcceptRequest}
          />
          </motion.div>
        )}

        {activeTab === "bluelight" && (
          <motion.div
            key="seeker-tab-bluelight"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
          <SeekerBlueLightTab
            isSignedIn={Boolean(firebaseUser)}
            currentUid={firebaseUser?.uid || ""}
            actorName={userProfile?.name || "Seeker"}
            bookings={seekerBookings}
            hangoutSessions={hangoutSessions}
            selectedBookingId={blueLightBookingId}
            partnerPhotoByKey={partnerPhotoByKey}
            reviewedBookingIds={reviewedBookingIds}
            onSelectBookingId={(id) => setBlueLightBookingId(id)}
            onReplayMergingHands={(bk, sess) => {
              seenActivationIdsRef.current.add(bk.bookingId);
              setHandsIntroPair({ booking: bk, session: sess });
            }}
            onOpenReview={(bk) => setReviewBooking(bk)}
            onOpenChat={openChatForBooking}
            onExploreHome={() => switchSeekerTab("home")}
            onGoToBookings={() => switchSeekerTab("bookings")}
            onOpenSignIn={() => {
              setPendingBookingCompanion(null);
              setAuthInitialMode("signin");
              setAuthModalOpen(true);
            }}
          />
          </motion.div>
        )}

        {activeTab === "profile" && (
          <motion.div
            key="seeker-tab-profile"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 pb-12"
          >
            <SeekerProfileTab
              payments={seekerPayments}
              notifications={seekerNotifications}
              onOpenAuth={(mode, role) => {
                setPendingBookingCompanion(null);
                setPendingBookingPartner(null);
                setAuthInitialMode(mode);
                setAuthDefaultRole(role || "seeker");
                setAuthModalOpen(true);
              }}
              onOpenPartnerPortal={() => switchMode("partner")}
              onSwitchRole={() => switchMode("gateway")}
              isolatedSeekerMode={true}
              onOpenAdminPortal={isAdmin ? () => setAdminOpen(true) : undefined}
            />

            <div className="max-w-4xl mx-auto px-5 sm:px-8">
              <button
                type="button"
                onClick={() => setShowFaq((prev) => !prev)}
                className="text-xs font-bold text-[#0A2EB8] hover:underline cursor-pointer"
              >
                {showFaq ? "Hide Help & FAQ ↑" : "Need help? View FAQ →"}
              </button>
              {showFaq && (
                <div className="mt-4">
                  <FaqSection onJoinWaitlist={() => switchSeekerTab("home")} />
                </div>
              )}
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </main>

      {/* 3. QUIET FOOTER (DESKTOP) */}
      <footer className="hidden md:block bg-[#011C92] text-white/85 py-6 border-t border-white/10 mt-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/Happy_Hangouts_Logo_1d102f6e.jpg"
              alt="Happy Hangouts"
              className="w-6 h-6 rounded object-cover"
            />
            <span className="font-display font-bold text-white">Happy Hangouts</span>
            <span className="text-white/60">· Akele Kyun? Happy Hangouts Hai Na!</span>
          </div>
          <div className="flex items-center gap-5 text-white/80">
            <button
              type="button"
              onClick={() => switchSeekerTab("bookings")}
              className="hover:text-white cursor-pointer"
            >
              Your Bookings
            </button>
            <button
              type="button"
              onClick={() => switchSeekerTab("bluelight")}
              className="hover:text-white cursor-pointer"
            >
              Blue Light
            </button>
            <button
              type="button"
              onClick={() => switchMode("gateway")}
              className="hover:text-white cursor-pointer"
            >
              Switch Role
            </button>
            <a
              href="https://wa.me/917217813236"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#FFC83D] hover:underline"
            >
              WhatsApp Support
            </a>
          </div>
        </div>
      </footer>

      {/* 4. MOBILE BOTTOM TAB BAR (4 HANGOUT SEEKER TABS) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B1230]/95 backdrop-blur-md text-white border-t border-white/10 h-[60px]"
      >
        <div className="grid grid-cols-4 h-full">
          <button
            type="button"
            onClick={() => switchSeekerTab("home")}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              activeTab === "home" ? "text-white" : "text-white/65"
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
            {activeTab === "home" && (
              <motion.span
                layoutId="seekerMobileTabBar"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute bottom-0 left-3 right-3 h-[3px] rounded-t-full bg-[#FFC83D]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => switchSeekerTab("bookings")}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              activeTab === "bookings" ? "text-white" : "text-white/65"
            }`}
          >
            <CalendarCheck className="w-4 h-4" />
            <span>Bookings</span>
            {activeBookingsAndReqsCount > 0 && (
              <span className="absolute top-1.5 right-4 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FFC83D] text-[#0B1230] text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                {activeBookingsAndReqsCount}
              </span>
            )}
            {activeTab === "bookings" && (
              <motion.span
                layoutId="seekerMobileTabBar"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute bottom-0 left-3 right-3 h-[3px] rounded-t-full bg-[#FFC83D]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => switchSeekerTab("bluelight")}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              activeTab === "bluelight" ? "text-[#3DAAFC]" : "text-white/65"
            }`}
          >
            <Radio className="w-4 h-4 text-[#3DAAFC]" />
            <span>Blue Light</span>
            {liveSessions.length > 0 && (
              <span className="absolute top-1.5 right-4 w-2 h-2 rounded-full bg-[#3DAAFC] animate-pulse" />
            )}
            {activeTab === "bluelight" && (
              <motion.span
                layoutId="seekerMobileTabBar"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute bottom-0 left-3 right-3 h-[3px] rounded-t-full bg-[#3DAAFC]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => switchSeekerTab("profile")}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              activeTab === "profile" ? "text-white" : "text-white/65"
            }`}
          >
            <UserIcon className="w-4 h-4" />
            <span>Profile</span>
            {activeTab === "profile" && (
              <motion.span
                layoutId="seekerMobileTabBar"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute bottom-0 left-3 right-3 h-[3px] rounded-t-full bg-[#FFC83D]"
              />
            )}
          </button>
        </div>
      </nav>

      {/* CURATED BOOKING MODAL & LIVE DISPATCHER */}
      <AnimatePresence>
        {bookingCompanion && isDispatching && (
          <HangoutRequestDispatcher
            companion={bookingCompanion}
            meetingLocation={bookingLocation}
            meetingDate={bookingDate}
            meetingTime={`${bookingTime} · ${bookingStartHour}`}
            durationPrice={activeCreatedBooking?.chargedPriceInr ?? activeModalPricing.chargedPriceInr}
            durationLabel={activeCreatedBooking?.durationLabel ?? formatDurationLabel(bookingDurationMinutes)}
            bookingId={activeBookingId}
            happyKeyPin={activeHappyKeyPin}
            isFirstFree={false}
            womenOnly={bookingWomenOnly}
            seekerName={userProfile?.name}
            seekerPhone={userProfile?.phone}
            isAlreadyUnlocked={unlockedPartnerIds.includes(bookingCompanion.id)}
            onPartnerAccepted={(acceptedId) => {
              setUnlockedPartnerIds((prev) =>
                prev.includes(acceptedId) ? prev : [...prev, acceptedId]
              );
            }}
            onClose={() => {
              setIsDispatching(false);
              setBookingCompanion(null);
              setActiveCreatedBooking(null);
            }}
            onMatchAnother={() => {
              setIsDispatching(false);
              setBookingCompanion(null);
              setActiveCreatedBooking(null);
              switchSeekerTab("home");
            }}
            canAutoAccept={Boolean(
              activeCreatedBooking &&
                (isAdmin ||
                  activeCreatedBooking.partnerUid.startsWith("platform_partner_"))
            )}
            autoAcceptBusy={autoAcceptDispatchBusy}
            onAutoAcceptNow={async () => {
              if (!activeCreatedBooking || !userProfile) return;
              setAutoAcceptDispatchBusy(true);
              try {
                await selfTestAutoAcceptBooking({
                  booking: activeCreatedBooking,
                  actorName: userProfile.name,
                });
                audio.playSuccess();
                const targetId = activeCreatedBooking.bookingId;
                setIsDispatching(false);
                setBookingCompanion(null);
                setActiveCreatedBooking(null);
                switchSeekerTab("bluelight", targetId);
              } catch (err: any) {
                setPassNotice(err?.message || "Could not auto-accept booking.");
                setIsDispatching(false);
                setBookingCompanion(null);
                setActiveCreatedBooking(null);
                switchSeekerTab("bookings");
              } finally {
                setAutoAcceptDispatchBusy(false);
              }
            }}
            triggerBoom={triggerBoom}
          />
        )}

        {bookingCompanion && !isDispatching && (
          <div className="fixed inset-0 z-50 bg-[#0B1230]/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-white border border-[#0B1230]/15 rounded-2xl p-5 sm:p-7 max-w-lg w-full shadow-2xl relative max-h-[92vh] overflow-y-auto my-auto"
            >
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setBookingCompanion(null);
                }}
                aria-label="Close modal"
                className="absolute top-4 right-4 p-2 rounded-full border border-[#0B1230]/12 hover:bg-[#F8FAFC] cursor-pointer text-[#475569] min-w-[36px] min-h-[36px] flex items-center justify-center bg-white"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3.5 mb-5 pr-8">
                <img
                  src={bookingCompanion.interestPhoto}
                  alt={bookingCompanion.interestPhotoAlt}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-xl object-cover border border-[#0B1230]/10 shrink-0"
                />
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-[#0A2EB8] block">
                    Step 5 · Confirm Your Hire Terms ({bookingCompanion.categoryLabel})
                  </span>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#0B1230] leading-snug">
                    Hire{" "}
                    {bookingWomenOnly
                      ? bookingCompanion.womenCaptainName
                      : bookingCompanion.name}
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5 truncate">
                    {bookingCompanion.experienceTitle} · {bookingCompanion.rating}★ ({getCuratedPartnerReviews(bookingCompanion.id).length} reviews)
                  </p>
                </div>
              </div>

              {bookingSuccess ? (
                <div className="text-center py-6 space-y-4">
                  <div className="w-12 h-12 bg-[#19C37D]/15 text-[#19C37D] rounded-full flex items-center justify-center mx-auto font-bold text-xl">
                    ✓
                  </div>
                  <h4 className="font-display text-2xl text-[#0B1230]">Experience Spot Reserved</h4>
                  <button
                    type="button"
                    onClick={() => setBookingCompanion(null)}
                    className="btn w-full py-3"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15 text-xs text-[#0B1230] flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#0A2EB8] shrink-0 mt-0.5" />
                    <span>
                      Partner&apos;s profile photo stays private and unlocks only after{" "}
                      <strong>
                        {bookingWomenOnly
                          ? bookingCompanion.womenCaptainName
                          : bookingCompanion.name}
                      </strong>{" "}
                      accepts your request. Protected by <strong>Blue Light</strong> code swap at the venue.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBookingWomenOnly(false);
                        setWomenOnlyConfirmed(false);
                        setBookingError(null);
                      }}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                        !bookingWomenOnly
                          ? "bg-[#0A2EB8] text-white border-[#0A2EB8]"
                          : "bg-white text-[#0B1230] border-[#0B1230]/15"
                      }`}
                    >
                      <span className="block text-xs font-bold">Standard Open</span>
                      <span className={`block text-[10px] ${!bookingWomenOnly ? "text-white/80" : "text-[#475569]"}`}>
                        Any verified partner
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setBookingWomenOnly(true);
                        if (userProfile?.gender === "female") setWomenOnlyConfirmed(true);
                        setBookingError(null);
                      }}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                        bookingWomenOnly
                          ? "bg-[#011C92] text-white border-[#011C92]"
                          : "bg-white text-[#0B1230] border-[#0B1230]/15"
                      }`}
                    >
                      <span className="block text-xs font-bold">Women-Only Preference</span>
                      <span className={`block text-[10px] ${bookingWomenOnly ? "text-[#FFC83D]" : "text-[#475569]"}`}>
                        Optional · Female partner
                      </span>
                    </button>
                  </div>

                  {bookingWomenOnly && (
                    <label className="p-2.5 bg-[#F8FAFC] border border-[#0B1230]/10 rounded-xl flex items-start gap-2 text-xs text-[#0B1230] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={womenOnlyConfirmed}
                        onChange={(e) => setWomenOnlyConfirmed(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#0A2EB8] shrink-0"
                      />
                      <span>Confirm optional Women-Only preference (for female members).</span>
                    </label>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0B1230] mb-1">Day</label>
                      <select
                        value={bookingDate}
                        onChange={(e) => setBookingDate(e.target.value)}
                        className="w-full text-sm"
                      >
                        <option>Tomorrow (Weekday)</option>
                        <option>Next Weekday</option>
                        <option>This Saturday</option>
                        <option>This Sunday</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0B1230] mb-1">Start Time (2-Hr Rule)</label>
                      <select
                        value={bookingStartHour}
                        onChange={(e) => setBookingStartHour(e.target.value)}
                        className="w-full text-sm"
                      >
                        <option value="6:30 AM">6:30 AM</option>
                        <option value="7:30 AM">7:30 AM</option>
                        <option value="5:00 PM">5:00 PM</option>
                        <option value="6:30 PM">6:30 PM</option>
                        <option value="7:30 PM">7:30 PM</option>
                      </select>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#475569] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
                    <span>
                      Send request by <strong>{getAdvanceCutoffLabel(bookingStartHour)}</strong>.
                    </span>
                  </p>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1">Public Meeting Spot</label>
                    <input
                      type="text"
                      value={bookingLocation}
                      onChange={(e) => setBookingLocation(e.target.value)}
                      placeholder="e.g. Blue Tokai CyberHub"
                      className="w-full text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1.5">
                      Companion Duration &amp; Time Rate (30 min min)
                    </label>
                    <DurationUpgradeStepper
                      variant="card"
                      durationMinutes={bookingDurationMinutes}
                      priceInr={activeModalPricing.chargedPriceInr}
                      nextIncrementInr={curatedModalNextIncrementInr}
                      onChange={(nextMins) =>
                        setBookingDuration(minutesToDurationKey(nextMins))
                      }
                      subtitle={`30 min minimum · Tap +30 min to upgrade time & price`}
                    />
                  </div>

                  <div className="p-3.5 bg-[#F8FAFC] border border-[#0B1230]/10 rounded-xl space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569]">
                        Companion Time Rate ({activeModalPricing.durationLabel})
                      </span>
                      <span className="font-display text-base font-extrabold text-[#0B1230] tabular-nums">
                        ₹{activeModalPricing.chargedPriceInr}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#475569]">
                      Covers your companion&apos;s time only. Court bookings, venue entry tickets &amp; food bills are separate at the spot.
                    </p>
                  </div>

                  {bookingError && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-400 text-amber-900 text-xs font-medium">
                      {bookingError}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={bookingSubmitting}
                    onClick={handleConfirmBooking}
                    className="btn w-full py-3.5 text-sm min-h-[46px]"
                  >
                    {bookingSubmitting
                      ? "Sending Hire Offer..."
                      : `Hire ${
                          bookingWomenOnly
                            ? bookingCompanion.womenCaptainName
                            : bookingCompanion.name
                        } (${bookingStartHour} · ₹${activeModalPricing.chargedPriceInr})`}
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <PartnerPortal
        isOpen={partnerPortalOpen}
        onClose={() => setPartnerPortalOpen(false)}
        onOpenAuth={() => {
          setPendingBookingCompanion(null);
          setPendingBookingPartner(null);
          setAuthInitialMode("signup");
          setAuthDefaultRole("partner");
          setAuthModalOpen(true);
        }}
      />

      <SeekerBookingsModal
        isOpen={seekerBookingsOpen}
        onClose={() => setSeekerBookingsOpen(false)}
      />

      <ReportExperienceModal
        experience={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitted={(expId) =>
          setReportedIds((prev) => (prev.includes(expId) ? prev : [...prev, expId]))
        }
      />

      <ExperiencePartnerPickerModal
        experience={pickerExperience}
        allExperiences={COMPANIONS}
        approvedPartners={approvedPartners}
        openSlots={openAvailabilitySlots}
        publishedReviews={publishedReviews}
        selectedDuration={selectedDuration}
        womenOnlyDefault={womenOnlyFilter}
        selectedCityDefault={selectedCity}
        selectedHubDefault={selectedHub}
        selectedTimeSlotDefault={selectedTimeSlot}
        onClose={() => setPickerExperience(null)}
        onSelectLivePartner={(partner, prefs) => {
          const effectiveDur = prefs?.durationKey || selectedDuration;
          const durationMinutes = durationKeyToMinutes(effectiveDur);
          const slotPref =
            prefs?.slotFilter && prefs.slotFilter !== "all"
              ? prefs.slotFilter
              : selectedTimeSlot;
          const slotMeta =
            SEEKER_TIME_SLOTS.find((s) => s.id === slotPref) || SEEKER_TIME_SLOTS[0];
          const chosenHub =
            prefs?.hub && prefs.hub !== "all"
              ? prefs.hub
              : selectedHub !== "all"
              ? selectedHub
              : undefined;
          setActivePartnerDraft({
            categoryId: pickerExperience?.act,
            durationMinutes,
            womenOnlyRequested: womenOnlyFilter,
            selectedHub: chosenHub,
            customTime:
              slotPref !== "all" ? slotMeta.defaultStartTime24 : undefined,
          });
          setPickerExperience(null);
          setSelectedLivePartner(partner);
        }}
        onSelectCuratedPartnerBook={handleBookSelectedCuratedPartner}
      />

      <PartnerDetailModal
        partner={liveSelectedPartner}
        initialDraft={activePartnerDraft}
        onClose={() => {
          setSelectedLivePartner(null);
          setActivePartnerDraft(null);
        }}
        onRequireAuth={(draft) => {
          if (liveSelectedPartner) {
            setPendingBookingPartner(liveSelectedPartner);
            setPendingPartnerDraft(draft || null);
          }
          setSelectedLivePartner(null);
          setPendingBookingCompanion(null);
          setAuthInitialMode("signup");
          setAuthDefaultRole("seeker");
          setAuthModalOpen(true);
        }}
      />

      <PaymentCheckoutModal
        request={checkoutRequest}
        partnerName={
          (checkoutRequest && partnerNameById[checkoutRequest.partnerId]) ||
          "Verified Partner"
        }
        seekerProfile={userProfile}
        onClose={() => setCheckoutRequest(null)}
        onConfirmed={({ happyKeyPin }) => {
          setPassNotice(
            `Payment verified! Your pass is CONFIRMED (Happy Key ${happyKeyPin}). Swap meeting codes at the venue to light up the Blue Light.`
          );
        }}
      />

      <ReviewModal
        booking={reviewBooking}
        onClose={() => setReviewBooking(null)}
        onSubmitted={() => {
          setPassNotice("Thank you! Your verified review has been published.");
        }}
      />

      <MergingHandsAnimationModal
        isOpen={Boolean(handsIntroPair)}
        seekerName={handsIntroPair?.session.seekerName || userProfile?.name || "Seeker"}
        partnerName={handsIntroPair?.session.partnerName || "Partner"}
        activityTitle={handsIntroPair?.session.activityTitle || "Happy Hangout"}
        startedAtMs={handsIntroPair?.session.startedAtMs}
        onComplete={() => {
          if (handsIntroPair) {
            setBlueLightBookingId(handsIntroPair.booking.bookingId);
            setActiveTab("bluelight");
          }
          setHandsIntroPair(null);
        }}
      />

      <ActiveHangoutModal
        isOpen={Boolean(activeHangoutPair)}
        booking={activeHangoutPair?.booking || null}
        initialSession={activeHangoutPair?.session || null}
        role="seeker"
        actorName={userProfile?.name || "Seeker"}
        alreadyReviewed={
          activeHangoutPair
            ? reviewedBookingIds.has(activeHangoutPair.booking.bookingId)
            : false
        }
        onClose={() => setActiveHangoutPair(null)}
        onOpenReview={(bk) => setReviewBooking(bk)}
        onOpenChat={openChatForBooking}
      />

      <BookingDetailsModal
        booking={detailsBooking}
        linkedSession={
          detailsBooking
            ? hangoutSessions.find((s) => s.bookingId === detailsBooking.bookingId)
            : undefined
        }
        partnerPhotoUrl={
          detailsBooking
            ? partnerPhotoByKey[detailsBooking.partnerId] ||
              partnerPhotoByKey[detailsBooking.partnerName]
            : undefined
        }
        partnerInfo={
          detailsBooking
            ? partnerInfoByKey[detailsBooking.partnerId] ||
              partnerInfoByKey[detailsBooking.partnerName]
            : undefined
        }
        alreadyReviewed={
          detailsBooking ? reviewedBookingIds.has(detailsBooking.bookingId) : false
        }
        busy={detailsBooking ? busyPassId === detailsBooking.bookingId : false}
        canAutoAccept={Boolean(
          detailsBooking &&
            (isAdmin || detailsBooking.partnerUid.startsWith("platform_partner_"))
        )}
        onAutoAcceptBooking={handleAutoAcceptBooking}
        onOpenChat={(bk) => {
          setDetailsBooking(null);
          openChatForBooking(bk);
        }}
        onClose={() => setDetailsBooking(null)}
        onOpenBlueLight={(bk) => {
          setDetailsBooking(null);
          switchSeekerTab("bluelight", bk.bookingId);
        }}
        onCancelBooking={async (bk) => {
          await handleCancelBooking(bk);
          setDetailsBooking(null);
        }}
        onReviewBooking={(bk) => {
          setDetailsBooking(null);
          setReviewBooking(bk);
        }}
      />
          </motion.div>
        )}
      </AnimatePresence>
      {sharedOverlays}
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<MarketplaceHome />} />
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/login" element={<AuthPage />} />
      <Route path="/signup" element={<AuthPage />} />
      <Route path="/reset-password" element={<AuthPage />} />
      <Route
        path="/seeker"
        element={
          <ProtectedRoute allowedRoles={["seeker", "partner", "admin"]}>
            <SeekerWorkspacePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/partner"
        element={
          <ProtectedRoute allowedRoles={["seeker", "partner", "admin"]}>
            <PartnerWorkspacePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={["admin"]}>
            <AdminWorkspacePage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

