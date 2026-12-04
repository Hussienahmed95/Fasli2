import {integer,sqliteTable,text,primaryKey} from "drizzle-orm/sqlite-core";
export const teams=sqliteTable("teams",{id:text("id").primaryKey(),name:text("name").notNull(),owner:text("owner").notNull(),invite:text("invite").notNull().unique(),data:text("data").notNull(),version:integer("version").notNull().default(0)});
export const members=sqliteTable("members",{team:text("team").notNull(),person:text("person").notNull(),name:text("name").notNull()},t=>[primaryKey({columns:[t.team,t.person]})]);
export const teachers=sqliteTable("teachers",{id:text("id").primaryKey(),email:text("email").notNull().unique(),salt:text("salt").notNull(),verifier:text("verifier").notNull(),records:text("records").notNull(),revision:integer("revision").notNull().default(0)});
export const sessions=sqliteTable("teacher_sessions",{digest:text("digest").primaryKey(),teacher:text("teacher").notNull(),expires:integer("expires").notNull()});
export const attempts=sqliteTable("auth_attempts",{bucket:text("bucket").primaryKey(),count:integer("count").notNull(),expires:integer("expires").notNull()});
