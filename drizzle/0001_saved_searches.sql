CREATE TABLE "saved_searches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"keyword" text NOT NULL,
	"min_price" integer,
	"max_price" integer,
	"city" text,
	"radius_km" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
