export interface UKeyCertificate {
  subject: string
  issuer: string
  serialNumber: string
  validTo: string
}

export interface SignatureChallenge {
  id: string
  digest: string
  action: string
  recordIds: string[]
  createdAt: string
}

export interface SignatureResult {
  signatureId: string
  certSerial: string
  signedAt: string
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function randomHex(length: number) {
  const alphabet = '0123456789ABCDEF'
  return Array.from(
    { length },
    () => alphabet[Math.floor(Math.random() * alphabet.length)],
  ).join('')
}

export const signatureService = {
  async detectUKey(): Promise<UKeyCertificate> {
    await wait(850)
    return {
      subject: '医院个人数字证书',
      issuer: '医院 CA',
      serialNumber: `CA-${randomHex(12)}`,
      validTo: '2028-12-31',
    }
  },

  async createChallenge(
    action: string,
    recordIds: string[],
  ): Promise<SignatureChallenge> {
    await wait(200)
    return {
      id: `sign-${Date.now()}`,
      digest: randomHex(64),
      action,
      recordIds,
      createdAt: new Date().toISOString(),
    }
  },

  async signWithPin(
    challenge: SignatureChallenge,
    pin: string,
    certificate: UKeyCertificate,
  ): Promise<SignatureResult> {
    await wait(500)
    if (pin !== '11111') {
      throw new Error('PIN 校验失败，请重新输入')
    }
    return {
      signatureId: `signature-${challenge.id}`,
      certSerial: certificate.serialNumber,
      signedAt: new Date().toISOString(),
    }
  },

  async verifySignature(
    challenge: SignatureChallenge,
    signature: SignatureResult,
  ): Promise<SignatureResult> {
    await wait(650)
    if (
      signature.signatureId !== `signature-${challenge.id}` ||
      !signature.certSerial
    ) {
      throw new Error('签名校验失败，请重新签名')
    }
    return signature
  },
}
