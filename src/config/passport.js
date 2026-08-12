import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { userModel } from "../models/userModel.js";
import "dotenv/config";

import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL:
        process.env.GOOGLE_URL ||
        "http://localhost:5000/api/v1/auth/google/callback",

      proxy: true,
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails[0].value;
        const avatar_url =
          profile.photos && profile.photos.length > 0
            ? profile.photos[0].value
            : null;

        // Kiểm tra xem user có trong DB chưa
        let user = await userModel.findByEmail(email);

        if (!user) {
          // Tự động tạo user mới nếu chưa có
          const newUser = {
            email: email,
            fullname: profile.displayName,
            avatar_url: avatar_url,
            password_hash: null,
            phone: null,
            role: "customer",
          };
          const result = await userModel.createNew(newUser);
          user = await userModel.findById(result.insertedId);
        } else if (!user.avatar_url && avatar_url) {
          await GET_DB()
            .collection(COLLECTIONS.USERS)
            .updateOne({ email }, { $set: { avatar_url } });
          user.avatar_url = avatar_url;
        }

        return done(null, user);
      } catch (error) {
        return done(error, null);
      }
    },
  ),
);

export default passport;
