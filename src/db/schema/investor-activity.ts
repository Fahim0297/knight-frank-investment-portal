// What investors do with a listing: shortlisting, registered interest, confidentiality agreements,
// memorandum downloads and enquiries to the Knight Frank team.
import { sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { properties } from "./properties";

export const enquiryTopic = pgEnum("enquiry_topic", ["further_information", "arrange_call", "arrange_viewing", "pricing_and_terms"]);
export const contactMethod = pgEnum("contact_method", ["email", "phone"]);
export const enquiryStatus = pgEnum("enquiry_status", ["new", "in_progress", "closed"]);

// Properties an investor has saved to compare or come back to
export const shortlistItems = pgTable(
  "shortlist_items",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.propertyId] }), index("shortlist_items_property_idx").on(t.propertyId)],
);

// A lead: the investor asked to hear more about a property without signing anything yet
export const interestRegistrations = pgTable(
  "interest_registrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    status: enquiryStatus("status").notNull().default("new"),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("interest_registrations_user_property_idx").on(t.userId, t.propertyId),
    index("interest_registrations_property_idx").on(t.propertyId),
    index("interest_registrations_status_idx").on(t.status, t.registeredAt),
  ],
);

// One agreement per investor and property; it unlocks that property's Investment Memorandum
export const ndaAgreements = pgTable(
  "nda_agreements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    signedName: text("signed_name").notNull(), // the name the investor typed as their signature
    company: text("company"),
    termsVersion: text("terms_version").notNull(),
    agreedAt: timestamp("agreed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("nda_agreements_user_property_idx").on(t.userId, t.propertyId),
    check("nda_agreements_signed_name_length", sql`char_length(${t.signedName}) between 2 and 120`),
  ],
);

export const imDownloads = pgTable(
  "im_downloads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    downloadedAt: timestamp("downloaded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("im_downloads_user_idx").on(t.userId, t.downloadedAt), index("im_downloads_property_idx").on(t.propertyId)],
);

export const enquiries = pgTable(
  "enquiries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id").references(() => properties.id, { onDelete: "set null" }),
    topic: enquiryTopic("topic").notNull(),
    contactMethod: contactMethod("contact_method").notNull(),
    phone: text("phone"),
    message: text("message").notNull(),
    status: enquiryStatus("status").notNull().default("new"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("enquiries_status_idx").on(t.status, t.createdAt),
    index("enquiries_user_idx").on(t.userId, t.createdAt),
    check("enquiries_phone_when_needed", sql`${t.contactMethod} = 'email' or ${t.phone} is not null`),
    check("enquiries_message_length", sql`char_length(${t.message}) between 1 and 2000`),
  ],
);

export const assistantEngine = pgEnum("assistant_engine", ["rules", "language_model"]);

// Questions asked of the assistant: the investor's own words and the search they became
export const assistantQueries = pgTable(
  "assistant_queries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    message: text("message").notNull(),
    engine: assistantEngine("engine").notNull(),
    model: text("model"), // the language model that read the question, e.g. openai/gpt-oss-20b
    searchHref: text("search_href").notNull(), // the portal address the question was turned into
    resultCount: integer("result_count").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("assistant_queries_user_idx").on(t.userId, t.createdAt),
    check("assistant_queries_message_length", sql`char_length(${t.message}) between 1 and 500`),
    check("assistant_queries_model_matches_engine", sql`(${t.engine} = 'language_model') = (${t.model} is not null)`),
  ],
);
