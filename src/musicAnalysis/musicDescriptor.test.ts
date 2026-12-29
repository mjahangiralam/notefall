import {describe,it,expect} from 'vitest'
import {instrumentPrompt,parseMusicDescriptor} from './musicDescriptor'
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
