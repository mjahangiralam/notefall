import {describe,it,expect} from 'vitest'
import {instrumentPrompt,parseMusicDescriptor,captionSuggestions} from './musicDescriptor'
describe('structured music caption handoff',()=>{
 const groups=['acoustic_piano','violin']
 it('uses only supported groups and retains uncertainty',()=>{
  const result=parseMusicDescriptor(JSON.stringify({description:'Piano and strings',instruments:[{group:'acoustic_piano',name:'Piano',role:'melody',certainty:'likely'},{group:'violin',name:'Violin',role:'harmony',certainty:'uncertain'},{group:'made_up',name:'Unknown texture',role:'texture',certainty:'likely'}],unmapped:['Other'] }),groups)
  expect(result.instruments.map(n=>n.group)).toEqual(groups)
  expect(result.instruments[1].certainty).toBe('uncertain')
  expect(result.unmapped).toEqual(['Other','Unknown texture'])
  expect(instrumentPrompt(groups)).toContain('acoustic_piano, violin')
 })
 it('fails invalid schema without inventing suggestions',()=>{
  expect(()=>parseMusicDescriptor('piano and drums',groups)).toThrow()
  expect(()=>parseMusicDescriptor('{}',groups)).toThrow()
  expect(()=>instrumentPrompt([])).toThrow()
 })
})

it('maps plain captions conservatively, with no implicit selection',()=>{
 const result=captionSuggestions('Electric piano, drums, violin. No guitar.', ['acoustic_piano','electric_piano','drums','violin','clean_electric_guitar'])
 expect(result.instruments.map(n=>n.group)).toEqual(['electric_piano','drums','violin'])
 expect(result.instruments.every(n=>n.certainty==='uncertain')).toBe(true)
 expect(captionSuggestions('An unknown sound.', ['drums']).instruments).toEqual([])
})
