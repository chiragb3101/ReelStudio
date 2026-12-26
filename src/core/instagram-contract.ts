import { z } from "zod";

export const instagramAsk = z.discriminatedUnion("do", [
  /** Empty for the songs that are trending. */
  z.object({ do: z.literal("songs"), search: z.string().trim().max(100) }),
  z.object({ do: z.literal("start"), caption: z.string().max(2200), song: z.string().regex(/^\d+$/).nullable() }),
  z.object({ do: z.literal("publish"), upload: z.string().regex(/^\d+$/) }),
]);
export type InstagramAsk = z.infer<typeof instagramAsk>;

export const instagramStatus = z.object({ available: z.boolean(), name: z.string().nullable() });
export type InstagramStatus = z.infer<typeof instagramStatus>;

const song = z.object({ id: z.string(), title: z.string(), artist: z.string(), link: z.string().nullable() });
export type InstagramSong = z.infer<typeof song>;

export const instagramSongs = z.object({ songs: z.array(song) });
export const instagramUpload = z.object({ upload: z.string() });
export const instagramSent = z.object({ sent: z.boolean() });
export const instagramDone = z.object({ done: z.object({ link: z.string().nullable() }).nullable() });
