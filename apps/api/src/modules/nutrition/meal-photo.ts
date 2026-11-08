import sharp from "sharp";
import { AppError } from "../../shared/errors/app-error.js";

/** Decode and re-encode private photos: no uploaded metadata or original bytes survive. */
export async function normalizeMealPhoto(value: string) {
  try {
    const bytes = Buffer.from(value.slice(value.indexOf(",") + 1), "base64");
    const image = sharp(bytes, {
      limitInputPixels: 1_000_000,
      failOn: "warning",
    });
    const meta = await image.metadata();
    if (meta.format !== "jpeg" || (meta.pages ?? 1) !== 1) throw new Error();
    const output = await image
      .rotate()
      .resize({
        width: 960,
        height: 960,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 75 })
      .toBuffer();
    const encoded = output.toString("base64");
    if (encoded.length > 160000) throw new Error();
    return encoded;
  } catch {
    throw new AppError(
      422,
      "INVALID_MEAL_PHOTO",
      "Choose a valid meal photo. Try a smaller image.",
    );
  }
}
