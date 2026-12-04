export interface RouteStopItem {
  id: string;
  routeId: number;
  placeId: string;
  stopOrder: number;
  distanceFromStart: string | null;
  notes: string | null;
  place?: {
    id: string;
    name: string;
    category: string;
    location: string | null;
    primaryImage: string | null;
    latitude: number | null;
    longitude: number | null;
  };
}

export interface Route {
  id: number;
  userId: number;
  title: string;
  coverImage: string | null;
  shortDescription: string | null;
  description: string | null;
  location: string | null;
  category: string;
  difficulty: string;
  visibility: string;
  distance: string | null;
  duration: string | null;
  places: any;
  stops?: RouteStopItem[];
  highlights: any;
  likesCount: number;
  commentsCount: number;
  createdAt: Date;
  updatedAt: Date;
  user?: {
    id: number;
    name: string | null;
    email: string;
    avatar?: string | null;
  };
}
