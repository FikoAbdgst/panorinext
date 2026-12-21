export type TestimonialFrame = {
  id: number;
  name: string;
  price: number;
  image_path: string | null;
};

export type TestimonialSource = "booth" | "flipbook";

export type TestimonialItem = {
  id: number;
  rating: number;
  emoji: string | null;
  name: string | null;
  message: string | null;
  caption: string | null;
  created_at: string;
  photo_url: string | null;
  photo_consent: boolean;
  is_featured: boolean;
  source: TestimonialSource;
  frame: TestimonialFrame | null;
};
