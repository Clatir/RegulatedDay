// D853: błąd zapisu w pamięci telefonu (IndexedDB) – polski komunikat z przyczyną: brak miejsca, zapis przerwany, dostęp odcięty.
import { describe, expect, it } from 'vitest'
import { IdbVfsPersistence, PhoneDb, StorageError, storageText } from '../../src/mobile/vfs/idb'
import { FakeIdb } from './fakeIdb'

const named = (name: string) => Object.assign(new Error(name), { name })

describe('D853: komunikat błędu zapisu w pamięci telefonu', () => {
  it('przyczyna w słowach: brak miejsca, zapis przerwany, inny błąd, dostęp odcięty', () => {
    expect(storageText(named('QuotaExceededError'), false)).toBe('Brak miejsca w pamięci telefonu – zwolnij miejsce, zmiany czekają.')
    expect(storageText(named('AbortError'), false)).toBe('Zapis w pamięci telefonu został przerwany (iOS wstrzymał aplikację) – zmiany czekają i zapiszą się ponownie.')
    expect(storageText(named('UnknownWriteError'), false)).toBe('Pamięć telefonu nie zapisała zmian (UnknownWriteError) – zmiany czekają i idą na OneDrive.')
    expect(new StorageError(named('UnknownError'), true).message).toBe('Pamięć telefonu nie zapisuje zmian (iOS odciął do niej dostęp) – zmiany idą na OneDrive.')
  })

  it('transakcja przerwana przez pełną pamięć (QuotaExceededError): zapis lustra odrzucony z tym komunikatem', async () => {
    const fake = new FakeIdb()
    const db = await PhoneDb.open('rd-test', fake as unknown as IDBFactory)
    const files = new IdbVfsPersistence(db)
    fake.abortNext = named('QuotaExceededError')
    await expect(files.write([{ path: '/rd/a.json', data: new Uint8Array([1]), mtimeMs: 1, dirty: 1, meta: null }], [])).rejects.toMatchObject({
      name: 'StorageError',
      message: 'Brak miejsca w pamięci telefonu – zwolnij miejsce, zmiany czekają.'
    })
    // Aborted with no error of its own: a write broken off.
    fake.abortNext = true
    await expect(files.write([{ path: '/rd/a.json', data: new Uint8Array([1]), mtimeMs: 1, dirty: 1, meta: null }], [])).rejects.toThrow('przerwany')
  })
})
