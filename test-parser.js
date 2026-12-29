'use strict';
const assert=require('node:assert/strict');
const {parse,ancestors,path}=require('./parser.js');
const fixture=`0 HEAD
0 @I1@ INDI
1 NAME Alex /Fiction/
1 BIRT
2 DATE 1980
2 SOUR @S1@
0 @I2@ INDI
1 NAME Ellis /Fiction/
1 SOUR @S1@
0 @I3@ INDI
1 NAME Jordan /Fiction/
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I3@
1 CHIL @I1@
0 @S1@ SOUR
1 TITL Fictional evidence
0 TRLR`;
const t=parse(fixture);
assert.deepEqual([t.people.size,t.families.size,t.sources.size,t.pairs.size,t.flags.length],[3,1,1,2,1]);
assert.equal(t.people.get('@I1@').name,'Alex Fiction');
assert.equal(ancestors(t,'@I1@',3).seen.size,3);
assert.deepEqual(path(t,'@I2@','@I1@'),['@I2@','@I1@']);
assert.deepEqual(path(t,'@I2@','@I3@'),['@I2@','@I3@']);
assert.equal(t.invalid,0);
assert.equal(t.dangling,0);
assert.throws(()=>parse('invalid'));
console.log('Synthetic parser, pedigree, source and kinship tests passed.');
