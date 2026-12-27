import assert from 'node:assert/strict'
import {fixtures,questions,judge} from './web/exam.mjs'
assert.equal(questions.length,8)
for(const q of questions)assert.equal(q.expected.length,fixtures.length)
const cell=(value,type='DOUBLE')=>({meta:[{name:'metric',type}],rows:[[value]]})
const test=(a,b,expected='1',tol='0')=>judge([cell(a),cell(b)],expected,tol).status
assert.equal(test('1','1.00'),'pass')
assert.equal(test('2','2'),'wrong')
assert.equal(test('1','2'),'split')
assert.equal(test(null,null),'shape')
assert.equal(test('1.01','0.99','1','0.01'),'split')
assert.equal(test('1.01','1.02','1','0.01'),'wrong')
assert.equal(test('1.01','1','1','0.01'),'pass')
assert.equal(test('9007199254740993','9007199254740993','9007199254740992'),'wrong')
assert.equal(judge([cell('1','VARCHAR'),cell('1')],'1','0').status,'shape')
console.log('Quiz grading checks passed')
