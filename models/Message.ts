import mongoose, { Document, Model, Schema } from "mongoose";

export interface IAttachment {
  url: string;
  name: string;
  size: number;
  mime: string;
  kind: "image" | "file";
}

export interface IReaction {
  emoji: string;
  users: mongoose.Types.ObjectId[];
}

export interface IMessage extends Document {
  conversationId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  text: string;
  type: "text" | "image" | "file";
  attachments: IAttachment[];
  replyTo: mongoose.Types.ObjectId | null;
  reactions: IReaction[];
  readBy: mongoose.Types.ObjectId[];
  deliveredTo: mongoose.Types.ObjectId[];
  editedAt: Date | null;
  deleted: boolean;
  clientId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const AttachmentSchema = new Schema<IAttachment>(
  {
    url: { type: String, required: true },
    name: { type: String, default: "attachment" },
    size: { type: Number, default: 0 },
    mime: { type: String, default: "application/octet-stream" },
    kind: { type: String, enum: ["image", "file"], default: "file" },
  },
  { _id: false }
);

const ReactionSchema = new Schema<IReaction>(
  {
    emoji: { type: String, required: true, maxlength: 12 },
    users: [{ type: Schema.Types.ObjectId, ref: "User" }],
  },
  { _id: false }
);

const MessageSchema = new Schema<IMessage>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },

    senderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    text: {
      type: String,
      default: "",
      maxlength: 4000,
    },

    type: {
      type: String,
      enum: ["text", "image", "file"],
      default: "text",
    },

    attachments: {
      type: [AttachmentSchema],
      default: [],
    },

    replyTo: {
      type: Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },

    reactions: {
      type: [ReactionSchema],
      default: [],
    },

    readBy: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    deliveredTo: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    editedAt: {
      type: Date,
      default: null,
    },

    deleted: {
      type: Boolean,
      default: false,
    },

    clientId: {
      type: String,
      default: "",
      maxlength: 64,
    },
  },
  {
    timestamps: true,
  }
);

MessageSchema.index({ conversationId: 1, createdAt: -1 });

const Message: Model<IMessage> =
  mongoose.models.Message || mongoose.model<IMessage>("Message", MessageSchema);

export default Message;
