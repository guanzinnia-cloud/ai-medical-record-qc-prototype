import { KeyRound, RefreshCw, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Modal } from './ui'
import {
  signatureService,
  type SignatureChallenge,
  type UKeyCertificate,
} from '../services/signatureService'

interface SignatureDetail {
  label: string
  value: string
}

interface SignatureRecord {
  name: string
  lsh: string
  dept?: string
  doctorName?: string
}

interface ElectronicSignatureModalProps {
  open: boolean
  action: string
  actionLabel: string
  signerName: string
  signerRole?: string
  recordIds: string[]
  details: SignatureDetail[]
  records?: SignatureRecord[]
  onClose: () => void
  onSigned: () => Promise<void> | void
}

type SignatureStep = 'detecting' | 'ready' | 'pin' | 'signing'

export function ElectronicSignatureModal({
  open,
  action,
  actionLabel,
  signerName,
  signerRole,
  recordIds,
  details,
  records,
  onClose,
  onSigned,
}: ElectronicSignatureModalProps) {
  const [step, setStep] = useState<SignatureStep>('detecting')
  const [certificate, setCertificate] = useState<UKeyCertificate | null>(null)
  const [challenge, setChallenge] = useState<SignatureChallenge | null>(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [retryTick, setRetryTick] = useState(0)
  const recordKey = recordIds.join('|')

  useEffect(() => {
    if (!open) return
    let alive = true
    setStep('detecting')
    setCertificate(null)
    setChallenge(null)
    setPin('')
    setError('')
    Promise.all([
      signatureService.detectUKey(),
      signatureService.createChallenge(action, recordIds),
    ])
      .then(([nextCertificate, nextChallenge]) => {
        if (!alive) return
        setCertificate(nextCertificate)
        setChallenge(nextChallenge)
        setStep('ready')
      })
      .catch((reason) => {
        if (!alive) return
        setError(reason instanceof Error ? reason.message : 'UKey 识别失败')
        setStep('detecting')
      })
    return () => {
      alive = false
    }
  }, [action, open, recordKey, retryTick])

  const verifyAndSign = async () => {
    if (!challenge || !certificate || pin.length < 5) return
    setStep('signing')
    setError('')
    try {
      const signature = await signatureService.signWithPin(
        challenge,
        pin,
        certificate,
      )
      await signatureService.verifySignature(challenge, signature)
      await onSigned()
      onClose()
    } catch (reason) {
      setStep('pin')
      setError(reason instanceof Error ? reason.message : '签名失败')
    }
  }

  const pinStep = step === 'pin' || step === 'signing'

  return (
    <Modal
      open={open}
      title={pinStep ? 'UKey 安全验证' : '电子签名'}
      onClose={onClose}
      footer={
        pinStep ? (
          <>
            <button
              className="btn"
              type="button"
              disabled={step === 'signing'}
              onClick={() => {
                setStep('ready')
                setPin('')
                setError('')
              }}
            >
              返回
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={pin.length < 5 || step === 'signing'}
              onClick={verifyAndSign}
            >
              {step === 'signing' ? '签名校验中...' : '验证并签名'}
            </button>
          </>
        ) : (
          <>
            <button className="btn" type="button" onClick={onClose}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={step !== 'ready'}
              onClick={() => {
                setPin('')
                setError('')
                setStep('pin')
              }}
            >
              电子签名并{actionLabel}
            </button>
          </>
        )
      }
    >
      <div className="detail-stack">
        <div className="confirm-summary">
          {details.map((detail) => (
            <div key={detail.label}>
              <span>{detail.label}</span>
              <strong>{detail.value}</strong>
            </div>
          ))}
          <div>
            <span>签名人</span>
            <strong>
              {signerName}
              {signerRole ? ` · ${signerRole}` : ''}
            </strong>
          </div>
        </div>

        <div className="ukey-status">
          {certificate ? (
            <ShieldCheck size={18} />
          ) : (
            <KeyRound size={18} />
          )}
          <div>
            <strong>
              {step === 'detecting'
                ? '正在识别 UKey'
                : certificate
                  ? 'UKey 已识别'
                  : '未识别到 UKey'}
            </strong>
            <span>
              {certificate
                ? `${certificate.subject} · ${certificate.serialNumber}`
                : '请插入 UKey'}
            </span>
          </div>
          {!certificate && step === 'detecting' ? (
            <button
              className="icon-btn"
              type="button"
              aria-label="重新检测UKey"
              onClick={() => setRetryTick((value) => value + 1)}
            >
              <RefreshCw size={14} />
            </button>
          ) : null}
        </div>

        {pinStep ? (
          <label className="form-field">
            <span>UKey PIN</span>
            <input
              className="input"
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              disabled={step === 'signing'}
              onChange={(event) => {
                setPin(event.target.value)
                setError('')
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && pin.length >= 5) {
                  void verifyAndSign()
                }
              }}
            />
          </label>
        ) : null}

        {records?.length ? (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>患者</th>
                  <th>流水号</th>
                  <th>科室</th>
                  {records.some((record) => record.doctorName) ? (
                    <th>医师</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.lsh}>
                    <td>{record.name}</td>
                    <td>{record.lsh}</td>
                    <td>{record.dept ?? '-'}</td>
                    {records.some((item) => item.doctorName) ? (
                      <td>{record.doctorName ?? '-'}</td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {error ? <div className="notice danger">{error}</div> : null}
      </div>
    </Modal>
  )
}
