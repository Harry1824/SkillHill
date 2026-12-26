import multer from "multer";
import { Request, Response, NextFunction } from "express";
import { BadRequestError } from "../../../middleware/error-handler.js";

const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AVATAR_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    // Basic MIME check; full magic-byte content validation occurs in service layer
    const allowedMimes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (allowedMimes.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(new BadRequestError("Invalid file type. Supported formats: JPEG, PNG, WebP"));
    }
  },
}).single("avatar");

export function avatarUploadMiddleware(req: Request, res: Response, next: NextFunction): void {
  upload(req, res, (err: any) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        req.resume();
        if (err.code === "LIMIT_FILE_SIZE") {
          return next(new BadRequestError("Profile picture exceeds the maximum allowed size of 5 MB"));
        }
        return next(new BadRequestError(`File upload error: ${err.message}`));
      }
      req.resume();
      return next(err);
    }
    next();
  });
}
