import interestLongDriveImg from "../assets/images/interest_long_drive_1797937414435.jpg";
import hangoutParkWalkImg from "../assets/images/hangout_park_walk_1794391404397.jpg";
import interestPouroverCoffeeImg from "../assets/images/interest_pourover_coffee_1794643860512.jpg";
import interestFounderBrainstormImg from "../assets/images/interest_founder_brainstorm_1796377433961.jpg";
import interestRunningTrackImg from "../assets/images/interest_running_track_1794643865023.jpg";
import interestBadmintonRacketsImg from "../assets/images/interest_badminton_rackets_1794904217019.jpg";
import interestAravalliTrekImg from "../assets/images/interest_aravalli_trek_1794643864039.jpg";
import interestChessCafeImg from "../assets/images/interest_chess_cafe_1794650755399.jpg";
import interestSundayPhotowalkImg from "../assets/images/interest_sunday_photowalk_1794650756069.jpg";

// Distinct backup pool so extra custom activities never repeat an image on screen
import interestSunderTrailImg from "../assets/images/interest_sunder_trail_1794643861853.jpg";
import interestWeekendHikeImg from "../assets/images/interest_weekend_hike_1794650755581.jpg";
import interestPickleballCourtImg from "../assets/images/interest_pickleball_court_1794650754588.jpg";
import interestLodhiJogImg from "../assets/images/interest_lodhi_jog_1794650754028.jpg";
import interestBoardgamesChaiImg from "../assets/images/interest_boardgames_chai_1794643864116.jpg";
import cyberhubTerraceCoffeeImg from "../assets/images/cyberhub_terrace_coffee_1794643257959.jpg";
import interestBookLatteWindowImg from "../assets/images/interest_book_latte_window_1794643861326.jpg";
import interestAcousticGuitarImg from "../assets/images/interest_acoustic_guitar_1794643864040.jpg";
import interestLanguageBistroImg from "../assets/images/interest_language_bistro_1794643863007.jpg";
import courtyardBoardgamesChaiImg from "../assets/images/courtyard_boardgames_chai_1794643259092.jpg";
import siriFortBadmintonImg from "../assets/images/siri_fort_badminton_1794643259030.jpg";
import interestBadmintonCourtImg from "../assets/images/interest_badminton_court_1794643859671.jpg";
import interestBadmintonNetImg from "../assets/images/interest_badminton_net_1794643859941.jpg";

const UNIQUE_PHOTO_POOL: string[] = [
  interestLongDriveImg,
  hangoutParkWalkImg,
  interestPouroverCoffeeImg,
  interestFounderBrainstormImg,
  interestRunningTrackImg,
  interestBadmintonRacketsImg,
  interestAravalliTrekImg,
  interestChessCafeImg,
  interestSundayPhotowalkImg,
  interestPickleballCourtImg,
  interestSunderTrailImg,
  interestWeekendHikeImg,
  interestLodhiJogImg,
  interestBoardgamesChaiImg,
  cyberhubTerraceCoffeeImg,
  interestBookLatteWindowImg,
  interestAcousticGuitarImg,
  interestLanguageBistroImg,
  courtyardBoardgamesChaiImg,
  siriFortBadmintonImg,
  interestBadmintonCourtImg,
  interestBadmintonNetImg,
];

function pickPrimaryPhoto(title: string, categoryId?: string): string {
  const lower = `${title || ""} ${categoryId || ""}`.toLowerCase();

  if (lower.includes("long drive") || lower.includes("drive")) {
    return interestLongDriveImg;
  }
  if (lower.includes("sunset park walk")) {
    return interestSunderTrailImg;
  }
  if (lower.includes("walk & talk") || lower.includes("walk and talk")) {
    return hangoutParkWalkImg;
  }
  if (lower.includes("product & startup")) {
    return cyberhubTerraceCoffeeImg;
  }
  if (lower.includes("startup") || lower.includes("founder") || lower.includes("idea")) {
    return interestFounderBrainstormImg;
  }
  if (lower.includes("board games & chai")) {
    return interestBoardgamesChaiImg;
  }
  if (lower.includes("chess") || lower.includes("board game") || lower.includes("catan")) {
    return interestChessCafeImg;
  }
  if (lower.includes("language exchange") || lower.includes("language")) {
    return interestLanguageBistroImg;
  }
  if (lower.includes("book & latte") || lower.includes("book") || lower.includes("read")) {
    return interestBookLatteWindowImg;
  }
  if (lower.includes("music") || lower.includes("guitar") || lower.includes("jam")) {
    return interestAcousticGuitarImg;
  }
  if (lower.includes("coffee") || lower.includes("chai") || lower.includes("latte")) {
    return interestPouroverCoffeeImg;
  }
  if (lower.includes("badminton doubles")) {
    return siriFortBadmintonImg;
  }
  if (lower.includes("pickleball") && !lower.includes("badminton")) {
    return interestPickleballCourtImg;
  }
  if (lower.includes("badminton") || lower.includes("racket") || lower.includes("tennis")) {
    return interestBadmintonRacketsImg;
  }
  if (lower.includes("5k jog") || lower.includes("lodhi jog")) {
    return interestLodhiJogImg;
  }
  if (lower.includes("morning run") || lower.includes("run") || lower.includes("jog") || lower.includes("5k")) {
    return interestRunningTrackImg;
  }
  if (lower.includes("aravalli trail")) {
    return interestWeekendHikeImg;
  }
  if (lower.includes("park walk") || lower.includes("trail") || lower.includes("hike") || lower.includes("trek")) {
    return interestAravalliTrekImg;
  }
  if (lower.includes("photo")) {
    return interestSundayPhotowalkImg;
  }

  switch ((categoryId || "").toLowerCase()) {
    case "running":
      return interestRunningTrackImg;
    case "rackets":
      return interestBadmintonRacketsImg;
    case "hike":
      return interestAravalliTrekImg;
    case "games_cafe":
      return interestChessCafeImg;
    case "photowalk":
      return interestSundayPhotowalkImg;
    case "founder_jam":
      return interestFounderBrainstormImg;
    default:
      return cyberhubTerraceCoffeeImg;
  }
}

/**
 * Returns a unique photo for each experience card.
 * If `usedPhotos` is provided, guarantees no two cards in the same list share a photo.
 */
export function getExperiencePhoto(
  title: string,
  categoryId?: string,
  usedPhotos?: Set<string>
): string {
  const preferred = pickPrimaryPhoto(title, categoryId);
  if (!usedPhotos) return preferred;
  if (!usedPhotos.has(preferred)) {
    usedPhotos.add(preferred);
    return preferred;
  }
  const unused = UNIQUE_PHOTO_POOL.find((img) => !usedPhotos.has(img));
  if (unused) {
    usedPhotos.add(unused);
    return unused;
  }
  return preferred;
}

export function getExperiencePhotoAlt(title: string): string {
  const clean = (title || "Hangout experience").trim();
  return `${clean} in Gurugram and Delhi`;
}
