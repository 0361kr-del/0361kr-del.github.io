import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildAiRequest} from '../functions/src/openai';
import {interviewPlanSchema,startGuided} from '../shared/interview-plan';
import {INQUIRY_DEPTH_RULES,inquiryFocus} from '../shared/inquiry-depth';
const plan=interviewPlanSchema.parse({version:2,topic:'미래 직업 인터뷰',mainCount:6});
const base={kind:'question',career:'요리사',questionLimit:48,fictionalDataConfirmed:true,interviewPlan:plan,transcript:[{role:'student',text:'열을 가해서 재료를 익혀요.'}]};
test('depth guidance applies to saved custom prompts without replacing them',()=>{
 const b=buildAiRequest({...base,ai:{interviewSystemPrompt:'내 수업의 기자 지침'},guided:{...startGuided(plan),stage:'MAIN',mainIndex:2,pendingAssessment:true}});
 assert(b.instructions.includes('내 수업의 기자 지침'));
 assert(b.instructions.includes(INQUIRY_DEPTH_RULES));
 const p=JSON.parse(b.input);
 assert.equal(p.allowedTransitions.sufficient.mainIndex,3);
 assert.match(p.inquiryFocusByAssessment.sufficient,/과학 연결/);
 assert.equal(p.allowedTransitions.needs_detail.mainIndex,2);
 assert.doesNotMatch(p.inquiryFocusByAssessment.needs_detail,/과학 연결/);
 assert.equal(b.max_output_tokens,500);
});
test('science followup stays on current topic; sufficient answer moves to verification',()=>{
 const b=buildAiRequest({...base,guided:{...startGuided(plan),stage:'MAIN',mainIndex:3,pendingAssessment:true}});
 const p=JSON.parse(b.input);
 assert.equal(p.allowedTransitions.needs_detail.mainIndex,3);
 assert.match(p.inquiryFocusByAssessment.needs_detail,/같은 과학 주제/);
 assert.equal(p.allowedTransitions.sufficient.mainIndex,4);
 assert.match(p.inquiryFocusByAssessment.sufficient,/확인 방법/);
});
test('refusal still skips science and exhausted followups still advance',()=>{
 for(const extra of [{transcript:[{role:'student',text:'건너뛰고 싶어요'}]},{guided:{...startGuided(plan),stage:'MAIN',mainIndex:3,followups:2,pendingAssessment:true}}]){
  const b=buildAiRequest({...base,guided:{...startGuided(plan),stage:'MAIN',mainIndex:3,pendingAssessment:true},...extra});
  const p=JSON.parse(b.input);assert.equal(p.allowedTransitions.needs_detail.mainIndex,4);
 }
});
test('opening, closing and end never receive a science assignment',()=>{
 for(const nextStage of ['INTRO','WARMUP','CLOSING','END']) assert.match(inquiryFocus({nextStage,mainIndex:3,followups:0},6),/추가하지 않는다/);
 assert.match(inquiryFocus({nextStage:'MAIN',mainIndex:2,followups:0},3),/과학 연결/);
 assert.doesNotMatch(inquiryFocus({nextStage:'MAIN',mainIndex:3,followups:0},3),/^확인 방법/);
});
test('article generation does not receive question planning instructions',()=>{
 const b=buildAiRequest({...base,kind:'article',transcript:[1,2,3].map(i=>({role:'student',text:`경험 ${i}`}))});
 assert(!b.instructions.includes(INQUIRY_DEPTH_RULES));assert.equal(JSON.parse(b.input).inquiryFocusByAssessment,undefined);
});
