export type Role = 'USER' | 'ADMIN';
export type Lang = 'RU' | 'KZ' | 'JA' | 'EN';
export type MediaType = 'IMAGE' | 'GIF' | 'VIDEO';

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: Role;
  language: Lang;
  createdAt: string;
}

export interface AuthResponse {
  user: SafeUser;
  accessToken: string;
  refreshToken: string;
}

export interface Specialist {
  id: string;
  name: string;
  photoUrl: string | null;
  bio: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  specializations: string[];
  lat: number | null;
  lng: number | null;
}

export interface ExerciseType {
  id: string;
  slug: string;
  icon: string;
  nameRu: string | null;
  nameKz: string | null;
  nameJa: string | null;
  nameEn: string | null;
  descriptionRu: string | null;
  descriptionKz: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  _count?: { exercises: number };
}

export interface OptionImage {
  imageUrl: string;
  isCorrect: boolean;
  labelRu: string;
  labelKz: string;
  labelJa: string;
  labelEn: string;
}

export interface Exercise {
  id: string;
  typeId: string;
  titleRu: string | null;
  titleKz: string | null;
  titleJa: string | null;
  titleEn: string | null;
  descriptionRu: string | null;
  descriptionKz: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  instructionRu: string | null;
  instructionKz: string | null;
  instructionJa: string | null;
  instructionEn: string | null;
  mediaUrl: string | null;
  mediaType: MediaType;
  durationSeconds: number | null;
  difficulty: number;
  order: number;
  optionImages: OptionImage[] | null;
}

export interface AacCategory {
  id: string;
  imageUrl: string;
  order: number;
  nameRu: string | null;
  nameKz: string | null;
  nameJa: string | null;
  nameEn: string | null;
  _count?: { cards: number };
}

export interface AacCard {
  id: string;
  categoryId: string;
  imageUrl: string;
  order: number;
  isCore: boolean;
  textRu: string | null;
  textKz: string | null;
  textJa: string | null;
  textEn: string | null;
}

export interface AdminChild {
  id: string;
  name: string;
  age: number;
  createdAt: string;
  _count: { exerciseSessions: number; pronunciationSessions: number };
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  language: Lang;
  createdAt: string;
  children: AdminChild[];
}

export interface Stats {
  users: number;
  children: number;
  exerciseSessionsLastWeek: number;
}

export interface UploadedMedia {
  url: string;
  mediaType: MediaType;
}
