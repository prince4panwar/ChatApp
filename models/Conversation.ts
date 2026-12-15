import mongoose, { Document, Model, Schema } from "mongoose";

export interface IConversation extends Document {
  participants: mongoose.Types.ObjectId[];
  admins: mongoose.Types.ObjectId[];
  isGroup: boolean;
  name: string;
  avatar: string;
  description: string;
  createdBy: mongoose.Types.ObjectId | null;
  lastMessage: string;
  lastMessageSenderId: mongoose.Types.ObjectId | null;
  lastMessageType: "text" | "image" | "file";
  lastMessageAt: Date | null;
  pinnedBy: mongoose.Types.ObjectId[];
  mutedBy: mongoose.Types.ObjectId[];
  hiddenFor: mongoose.Types.ObjectId[];
  clearedAt: Map<string, Date>;
  createdAt: Date;
  updatedAt: Date;
}

const ConversationSchema = new Schema<IConversation>(
  {
    participants: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],

    admins: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    isGroup: {
      type: Boolean,
      default: false,
    },

    name: {
      type: String,
      default: "",
      trim: true,
      maxlength: 80,
    },

    avatar: {
      type: String,
      default: "",
    },

    description: {
      type: String,
      default: "",
      maxlength: 200,
    },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    lastMessage: {
      type: String,
      default: "",
    },

    lastMessageSenderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    lastMessageType: {
      type: String,
      enum: ["text", "image", "file"],
      default: "text",
    },

    lastMessageAt: {
      type: Date,
      default: null,
    },

    pinnedBy: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    mutedBy: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    hiddenFor: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    clearedAt: {
      type: Map,
      of: Date,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

ConversationSchema.index({ participants: 1, lastMessageAt: -1 });

const Conversation: Model<IConversation> =
  mongoose.models.Conversation ||
  mongoose.model<IConversation>("Conversation", ConversationSchema);

export default Conversation;
