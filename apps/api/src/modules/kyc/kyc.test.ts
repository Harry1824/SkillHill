import { describe, it, expect, vi, beforeEach } from "vitest";
import { KycController } from "./kyc.controller.js";
import { UserKyc } from "../auth/models/user-kyc.model.js";
import { User } from "../auth/models/user.model.js";
import { decryptPii } from "../../utils/encryption.js";

describe("KYC Controller — Authenticated Encryption, AAD Binding & Safe Masking", () => {
  let controller: KycController;
  const next = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new KycController();
  });

  it("should encrypt PAN and banking fields with AAD user binding and store masked fields", async () => {
    const userId = "65f1a2b3c4d5e6f7a8b9c0d1";
    const req: any = {
      user: { id: userId },
      body: {
        panNumber: "ABCDE1234F",
        bankAccountNumber: "123456789012",
        ifscCode: "HDFC0001234",
        upiId: "player@okhdfcbank",
      },
    };

    let capturedKycDoc: any = null;
    vi.spyOn(UserKyc, "findOneAndUpdate").mockImplementation((_query, update: any) => {
      capturedKycDoc = {
        ...update.$set,
        createdAt: new Date(),
      };
      return Promise.resolve(capturedKycDoc) as any;
    });

    vi.spyOn(User, "findByIdAndUpdate").mockResolvedValue({} as any);

    const jsonMock = vi.fn();
    const res: any = {
      status: vi.fn().mockReturnValue({ json: jsonMock }),
    };

    await controller.submitKyc(req, res, next);

    expect(res.status).toHaveBeenCalledWith(200);
    const responseBody = jsonMock.mock.calls[0][0];

    // Assert API response contains only masked data
    expect(responseBody.kyc.status).toBe("pending");
    expect(responseBody.kyc.panLast4).toBe("234F");
    expect(responseBody.kyc.bankAccountLast4).toBe("9012");
    expect(responseBody.kyc.upiMasked).toBe("pl***@okhdfcbank");

    // Zero raw PAN or bank account in response
    expect(JSON.stringify(responseBody)).not.toContain("ABCDE1234F");
    expect(JSON.stringify(responseBody)).not.toContain("123456789012");

    // Verify stored encrypted ciphertext can be decrypted ONLY with the owning userId as AAD
    expect(capturedKycDoc.panEncrypted).toBeDefined();
    const decryptedPan = decryptPii(capturedKycDoc.panEncrypted, userId);
    expect(decryptedPan).toBe("ABCDE1234F");

    // Attempting to decrypt with a different user's ID as AAD must fail
    expect(() => decryptPii(capturedKycDoc.panEncrypted, "wrong_user_id")).toThrow();
  });

  it("should return masked KYC status on getMyKyc without leaking decrypted data", async () => {
    const userId = "65f1a2b3c4d5e6f7a8b9c0d1";
    const req: any = { user: { id: userId } };

    const mockKyc = {
      userId,
      status: "verified",
      panLast4: "5678",
      bankAccountLast4: "4321",
      upiMasked: "jo***@upi",
      verifiedAt: new Date(),
    };

    vi.spyOn(UserKyc, "findOne").mockReturnValue({
      exec: vi.fn().mockResolvedValue(mockKyc),
    } as any);

    const jsonMock = vi.fn();
    const res: any = {
      status: vi.fn().mockReturnValue({ json: jsonMock }),
    };

    await controller.getMyKyc(req, res, next);

    expect(res.status).toHaveBeenCalledWith(200);
    const response = jsonMock.mock.calls[0][0];
    expect(response.kyc.status).toBe("verified");
    expect(response.kyc.panLast4).toBe("5678");
  });
});
