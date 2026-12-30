import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {RUNTIME_FILES} from './runtime-files.mjs';

export const PREVIEW_HEAD='7091c4367f78778c7104ad55eeac87594660d291';
export const PREVIEW_TREE='abb812929f03bb421b062f259423ce5cd411995e';
export const HISTORICAL_HEAD='0543c15f5f47b441681a009d24bc08fa5c5f353d';
const expectedChanged=['_worker.js','app.js','index.html','styles.css'];
const git=(root,...args)=>execFileSync('git',['--no-optional-locks','-C',root,...args],{maxBuffer:16e6});
const ref=(root,name)=>git(root,'rev-parse','--verify',name).toString().trim();

export const normalizedBlob=input=>{
  const bytes=Buffer.from(input.toString('utf8').replace(/\r\n/g,'\n'));
  return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
};

export function buildPreviewReceipt(root='.'){
  assert.equal(ref(root,PREVIEW_HEAD+'^{tree}'),PREVIEW_TREE);
  git(root,'merge-base','--is-ancestor',HISTORICAL_HEAD,PREVIEW_HEAD);
  assert.equal(RUNTIME_FILES.length,18);
  const readBlobs=commit=>{
    const rows=git(root,'ls-tree','-z',commit,'--',...RUNTIME_FILES).toString('utf8').split('\0').filter(Boolean);
    const entries=Object.fromEntries(rows.map(row=>{
      const parsed=row.match(/^100644 blob ([0-9a-f]{40})\t(.+)$/);
      assert(parsed,'unexpected runtime tree entry');
      return [parsed[2],parsed[1]];
    }));
    assert.equal(Object.keys(entries).length,RUNTIME_FILES.length);
    return Object.fromEntries(RUNTIME_FILES.map(file=>[file,entries[file]]));
  };
  const runtimeBlobs=readBlobs(PREVIEW_HEAD),previous=readBlobs(HISTORICAL_HEAD);
  const changed=RUNTIME_FILES.filter(file=>runtimeBlobs[file]!==previous[file]).sort();
  assert.deepEqual(changed,expectedChanged);
  return {schema:'pitti.verified-preview-runtime.v1',previewHead:PREVIEW_HEAD,previewTree:PREVIEW_TREE,
    historicalHead:HISTORICAL_HEAD,runtimeBlobs,changed,
    browserEvidence:'HTTPS_FIXTURE_SMOKE_ONLY',productionVerified:false,androidAcceptance:'PENDING'};
}

export const TRADE_HEAD='d8c403e3c2207cc1971bde9bdbe3a511a918f35c';
const TRADE_PARENT='c5a2e5bd697f8362f9b51486a87a9ca0cf371fd8';
const TRADE_APP='32eae1224759d7d00cc8a8852c3d7afce3986eb8';
export const isPreviewBlob=blob=>[TRADE_APP,'f8b9faef561a9e5af34caa14649ce219628ed654'].includes(blob);

function successorReceipt(root){
  const prior=buildPreviewReceipt(root);
  assert.equal(ref(root,TRADE_HEAD+'^{tree}'),'16aec4c2f902654bf470320eb8e8efdaf9812cfa');
  assert.equal(ref(root,TRADE_HEAD+'^'),TRADE_PARENT);
  assert.equal(ref(root,TRADE_PARENT+'^{tree}'),'72bb322dc8186af38ff57411e03e72ed8932dfd9');
  git(root,'merge-base','--is-ancestor',PREVIEW_HEAD,TRADE_PARENT);
  git(root,'merge-base','--is-ancestor',TRADE_HEAD,'HEAD');
  const runtimeBlobs={...prior.runtimeBlobs,'app.js':TRADE_APP,
    'boone-trade-values-v1.mjs':'5bd05d42eeb7c91e11b349212feefa4b92943e17'};
  for(const [commit,expected] of [[TRADE_PARENT,prior.runtimeBlobs],[TRADE_HEAD,runtimeBlobs]]){
    const entries=git(root,'ls-tree','-z',commit,'--',...RUNTIME_FILES).toString().split('\0').filter(Boolean);
    assert.deepEqual(entries,RUNTIME_FILES.map(file=>'100644 blob '+expected[file]+'\t'+file).sort((a,b)=>
      Buffer.compare(Buffer.from(a.split('\t')[1]),Buffer.from(b.split('\t')[1]))));
  }
  return {...prior,previewHead:TRADE_HEAD,previewTree:ref(root,TRADE_HEAD+'^{tree}'),
    parentPreview:prior.previewHead,runtimeBlobs,changed:[...prior.changed,'boone-trade-values-v1.mjs'].sort()};
}

export function verifyActivePreview({root='.',read=file=>fs.readFileSync(root+'/'+file),receipt}={}){
  const appBlob=normalizedBlob(read('app.js'));
  if(receipt)assert.equal(appBlob,receipt.runtimeBlobs['app.js'],'runtime blob mismatch: app.js');
  const expected=appBlob===TRADE_APP?successorReceipt(root):buildPreviewReceipt(root);
  return verifyBytes(receipt??expected,expected,read);
}

// CI eligibility is independent of HTTPS smoke or publication authority.
export const CI_HEAD='d7d94350b3a21781030f68489c0684d4328f2a67';
const CI_APP='4b617f59526b414e0552d52e4f787a67a1c859d2';
export const PUBLIC266_HEAD='68da88eb2a618e105b4c745585b1b87d2afab26e';
export const PUBLIC266_BASE='b0a8c0aaf037271a35cf8d2261124605deb93f2c';
const public266Delta={
  '_worker.js':'7c8b2521967e66fd19f537af9d3be7ed5f110991',
  'weekly-evidence-v2.js':'c7ade172628d76f8db8d48961f30fa1e1aa93257'
};
export const ROSTER265_HEAD='c64d8abcde448fa1db6693b1c6c47056d71cb24e';
const CARD_WEEK_APP='2cfaeb957f7b7203c6166f707c9abdd067093acf';
const FALLBACK_DISPLAY_APP='ccd1618da7a73ccb90067845e56f15c89647ddb4';
const QB_HISTORY_APP='3435a46fca4ca2e692d69f5e7030e91ef83f03d3';
const RB_HISTORY_APP='495acf3ddeb7fc5c49ff2ce00dfe1ed59c867ed6';
const WR_HISTORY_APP='b292a799aaf44f052a9c9f7861c150c485724f27';
const KICKOFF_SYNC_APP='53eb9c1de29ce3ffda5e47cac00acb69214f5500';
const KICKOFF_APP='46d1cb42d72d65c6b31d79429c0af8bdda4836a1';
const FLEX_RANK_APP='cd9c5d1a584a7e7b51881f7377f8fd1a279dcbf1';
const KDST_APP='2f3de5b1bca3bc551ea8d7bb8cdac9d7a6ac2ec0';
const PROFILE_APP='a7892bdcebb7f8af14c42153bcb969d262d3e72a';
const NEWS5_APP='7a503bd3f008f9a1b2b182fa1603b328239f494c';
const HARD_ROCK_APP='5f66e39882141e88d2164681ba6e94c880c248c8';
const KICKER_DIRECT_APP='7cfce97312beaa7ab3cb84eab8e24ea67a6d5ae8';
const OWNED_DEFENSE_APP='0fd8f2365d7ae3a45733d8ce3681be2141340b73';
const CURRENT_POSITION_APP='4090645b7d8ddc7f0a79fca03f5fe18ee3f92107';
const CURRENT_FLEX_APP='1ba96cdafbc3b2e875fbd26d37d60c551dd61e78';
const FLEX_COMPARE_APP='c90ff3f80c3af2f90f17f0e976f4d95ee85bdf97';
const DST_FORM_APP='147c7ed937ae6f2f9ae41742403c904f890286bb';
const SKILL_FORM_APP='74440c95408096f638ac15ed7284fca67bfef4a6';
const OUTSIDE_APP='89e9add4cef4da9a4bf19478a5c352cbc3c6807b';
const QB_FORM_APP='ca76205d842af859f78d5864e077d10a52a7f538';
const POSITION_APP='0a3996c4e912bd1b46876cfc62a1b4e1ac9981e7';
const SCOREBOARD_APP='34a1fd6d69079371b038df882007d60409101a0f';
const USAGE_APP='97e4323a428a6861736dea0d8846d3d943a10101';
const SPECIAL_APP='521beaa234a2bf6843491b18dd58fb9d925c70c2';
const ROSTER265_APP='d5b355e49d82ea25fca70946cb92d5d4e66a55a5';
export const FOUR264_HEAD='46aee87f0792515ff55e226756b8d6eb6a95f6ce';
const FOUR264_APP='3f86a318ba552362032f76259817b6a646044607';
export const DST264_HEAD='94090b6379e3eb96cdd83e31b47579b57112b15b';
const DST264_APP='16b4eead3f2be33fed35ee482c666cfba7f382ba';
export const CONTEXT263_HEAD='917853fddb1fc2cfc9f54a2672637ea5aa0fe7f0';
const CONTEXT263_APP='f0ba8b813f45bff9358f9c989892f60ec7ceb2b0';
export const SCHEDULE262_HEAD='b978989488af510a81ccba8cc4ce9965325bb3f3';
const SCHEDULE262_APP='1b5797d3380a990d60777c36f4aabfad52983ce6';
export const DROP261_HEAD='a5d00dacdb827b7e435e8184da970a3702ad3518';
const DROP261_APP='2d4d27bbf80ba8faf8d5edb44c9792a3e7ce6ad8';
export const RANK260_HEAD='7462ef024a612b7fd39d6daaa756c7eb34376790';
const RANK260_APP='881c92489bcec1816fa458411bfe0ded45f0c6b9';
export const PANEL259_HEAD='277d797a4d1f40ffa7abd036d478f759d865783a';
const PANEL259_ENGINE='2e7fd10629a4a85c22afe60ca0157abad155bd73';
export const PLAN258_HEAD='a7120b8ca4f562e962dfd0e6a1d32eb2c2786729';
const PLAN258_APP='40063ff4fb81d414da2d8e41ccb1ee541e327325';
export const SOURCE257_HEAD='630c988f1dd4491509df9997b30f8c6b8db82d1e';
const SOURCE257_APP='dfca7c09bef01fca950daac018fe5553da26e8a7';
export const WINDSCOPE256_HEAD='9632c17cdc1bf06e0ca90e87dab7657e8ae909be';
const WINDSCOPE256_APP='3328738fcb09de4c1e2d0e8123e3ced43796987a';
export const BYE255_HEAD='97ee730387e3325db8a413b5a3f54cd3fe6cdf17';
const BYE255_APP='43e84e4b5b2e1e22f55f1d46e97177cbbc76a904';
export const RESUME254_HEAD='899564b2fb42f40ed0722ca1244a43cb11f71581';
const RESUME254_APP='0b8d97f506aae9b56282a41e29618433b417e1a0';
export const WAIVER253_HEAD='2087321ef77986d9782bc555a535967c01ca5ae0';
const WAIVER253_APP='979ad20f66d2e46b0ab065945195c8afc24d67d4';
export const NEWSWEEK252_HEAD='57d47125e4ae6e456c1573ece2f1c89daa4647dd';
const NEWSWEEK252_APP='9e8b2f64def3cd1c5960451e06df8da643e483ab';
export const NEWSNAME252_HEAD='0f49436feb0539ac3d78f50200d37216bcef5f3f';
const NEWSNAME252_APP='9c486ad990955f4e1fd2f3173d51dbc362e0a618';
export const RECOVERY251_HEAD='c24f1e6f755bbe9f4af66c35bb5ad3775441dbf6';
const RECOVERY251_APP='482ff11e61d990cd0e6b4aa5c6b4141872b6e9ff';
export const BYE250_HEAD='e04cdef22cc95de2e19f4eaa846261faddaf2d1b';
const BYE250_APP='2caeb6526ad10851f3ed32907eb59b96176fb3fe';
export const PWA248_HEAD='57ed38505498b57c09e4842e24c4169bfb982548';
const PWA248_APP='47825c392bc2970ec0d9b23f09085128685c5eb9';
export const RB247_HEAD='c38f8d99227d236b76e8ec572e65e02520099736';
const RB247_APP='003023b60464aa8399f7783cbd6bd4d29397745d';
export const LINEUP_HEAD='f4d06e5e4e8230c30f46c831127ee097575dfb91';
const LINEUP_APP='436fedabe23f70a68a402c6ad94bbad5eed1088a';
export const DST_KICKER_HEAD='118320ee015e47e9ad5b33616211f765d85f08ab';
const DST_KICKER_APP='110e8bd0fd9baabd6d756c7852ac7fb8e5677ae0';
export const PAIR_HEAD='97ca7782f35c6489f21cc5f4118639af2b608f08';
const PAIR_APP='bdea1c389b6b4b784002c81669ca5407fb3ab30c';
export const STARTUP_HEAD='eca3aecf68e8ff7611e6d55d504c6e7e88a7a73f';
const STARTUP_APP='200556698d01060e2c6f93c644259e68841e190c';
export const PLAYOFF_HEAD='1e5f2357852c318e67b29ed5fa485f51d05cd5ff';
const PLAYOFF_APP='100ad854dfd738f292233b62002d8855a882c0ca';
export const NEWS_HEAD='a687a0e614e8762e43affb8329b9e310d569c316';
const NEWS_APP='b683cd3881d707b614f5dd944747ad8a5623efea';
export const STATUS_HEAD='86985dcaa538a68a91399f88bfa4483e658fee94';
const STATUS_APP='94e9453076943212ade2d974637ec3b3f84a2a8c';
export const isValidationBlob=blob=>blob===CARD_WEEK_APP||blob===FALLBACK_DISPLAY_APP||blob===QB_HISTORY_APP||blob===RB_HISTORY_APP||blob===WR_HISTORY_APP||blob===KICKOFF_SYNC_APP||blob===KICKOFF_APP||blob===FLEX_RANK_APP||blob===KDST_APP||blob===PROFILE_APP||blob===NEWS5_APP||blob===HARD_ROCK_APP||blob===KICKER_DIRECT_APP||blob===OWNED_DEFENSE_APP||blob===CURRENT_POSITION_APP||blob===CURRENT_FLEX_APP||blob===FLEX_COMPARE_APP||blob===DST_FORM_APP||blob===SKILL_FORM_APP||blob===OUTSIDE_APP||blob===QB_FORM_APP||(blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP||blob===ROSTER265_APP)||blob===FOUR264_APP||blob===DST264_APP||blob===CONTEXT263_APP||blob===SCHEDULE262_APP||blob===DROP261_APP||blob===RANK260_APP||blob===PLAN258_APP||blob===SOURCE257_APP||blob===WINDSCOPE256_APP||blob===BYE255_APP||blob===RESUME254_APP||blob===WAIVER253_APP||blob===NEWSWEEK252_APP||blob===NEWSNAME252_APP||blob===RECOVERY251_APP||blob===BYE250_APP||blob===PWA248_APP||blob===RB247_APP||blob===LINEUP_APP||blob===DST_KICKER_APP||blob===PAIR_APP||blob===STARTUP_APP||blob===PLAYOFF_APP||blob===NEWS_APP||blob===STATUS_APP||blob===CI_APP||isPreviewBlob(blob);
export function verifyValidationRuntime({root='.',read=file=>fs.readFileSync(root+'/'+file),receipt}={}){
  const actualApp=normalizedBlob(read('app.js'));
  const cardWeekParent=actualApp===CARD_WEEK_APP?'c2aaa42bc10f6fbdc2aeb21942b3060cf9bd06b8':null;
  const fallbackParent=cardWeekParent||actualApp===FALLBACK_DISPLAY_APP?'249686b8fb1398c2933c8d6e0e23d6381f803d7c':null;
  const qbHistoryParent=fallbackParent||actualApp===QB_HISTORY_APP?'bb92b39d5673c0e3c18a3f9b85876636bfb56a47':null;
  const rbParent=qbHistoryParent||actualApp===RB_HISTORY_APP?'aa478634ba4fec57fa5e76a54256ee637e525121':null;
  const wrParent=rbParent||actualApp===WR_HISTORY_APP?'36795b4c39f576e69e783d227d856b83f9f0f8ec':null;
  const syncParent=wrParent||actualApp===KICKOFF_SYNC_APP?'b966093d0ed2600327212f2517bd3fcf1f9701e5':null;
  const kickoffParent=syncParent||actualApp===KICKOFF_APP?'a4508b195eb4d73c31f28111b23d855a0b37eae3':null;
  const flexRankParent=kickoffParent||actualApp===FLEX_RANK_APP?'23cf149d6a6dfb2d0668b0848e78297041ab1d72':null;
  const kdstParent=flexRankParent||actualApp===KDST_APP?'87e1d47306395e32a8674b150148bbbaae5b69de':null;
  const profileParent=kdstParent||actualApp===PROFILE_APP?'7c08bbc0b5672cf6465abfdf94dfe335ef2bc38f':null;
  const news5Parent=profileParent||actualApp===NEWS5_APP?'4d5e69d96d8ea81a5361c9f70aef5332579c4a7a':null;
  const weatherParent=news5Parent||actualApp===HARD_ROCK_APP?'986b07e8928f56cdaf806f079deb9f1d4c8b4f1d':null;
  const kickerDirectParent=weatherParent||actualApp===KICKER_DIRECT_APP?'c6a5aaa5ad69f4c6b4ba50a1a180e55020187bf2':null;
  const defenseParent=kickerDirectParent||actualApp===OWNED_DEFENSE_APP?'15185060c8a89463d4d675fd4765ad30ff5c40bc':null;
  const positionPreviewParent=defenseParent||actualApp===CURRENT_POSITION_APP?'425c6e8f1f397c493c58663434a7fcebe2b31d34':null;
  const currentParent=positionPreviewParent||actualApp===CURRENT_FLEX_APP?'922ab78b82f9836022512118f14edd7a8f7271c9':null;
  const flexParent=currentParent||actualApp===FLEX_COMPARE_APP?'7425488b55abe4741b391f229870fed6b6aa0fb5':null;
  const dstParent=flexParent||actualApp===DST_FORM_APP?'dc3ee6ccb6195f6ceeb4dc4ba259d1dfc2d058ea':null;
  const formParent=dstParent||actualApp===SKILL_FORM_APP?'3a89f704cf47304a63ab71eac9f35a4c752b546e':null;
  const outsideParent=formParent||actualApp===OUTSIDE_APP?'15906b9934bf00eb5bd5d2a9c0d27aa27ca4d53c':null;
  const qbParent=outsideParent||actualApp===QB_FORM_APP?'1ec116736f6179b174f6dc0ac4de6c758f79f4c1':null;
  const blob=qbParent?POSITION_APP:actualApp; // Walk the sealed parent chain before applying the one-file delta.
  if(receipt)assert.equal(actualApp,receipt.runtimeBlobs['app.js'],'runtime blob mismatch: app.js');
  if(blob!==POSITION_APP&&blob!==SCOREBOARD_APP&&blob!==USAGE_APP&&blob!==SPECIAL_APP&&blob!==ROSTER265_APP&&blob!==FOUR264_APP&&blob!==DST264_APP&&blob!==CONTEXT263_APP&&blob!==SCHEDULE262_APP&&blob!==DROP261_APP&&blob!==RANK260_APP&&blob!==PLAN258_APP&&blob!==SOURCE257_APP&&blob!==WINDSCOPE256_APP&&blob!==BYE255_APP&&blob!==RESUME254_APP&&blob!==WAIVER253_APP&&blob!==NEWSWEEK252_APP&&blob!==NEWSNAME252_APP&&blob!==RECOVERY251_APP&&blob!==BYE250_APP&&blob!==PWA248_APP&&blob!==RB247_APP&&blob!==LINEUP_APP&&blob!==DST_KICKER_APP&&blob!==PAIR_APP&&blob!==STARTUP_APP&&blob!==PLAYOFF_APP&&blob!==NEWS_APP&&blob!==STATUS_APP&&blob!==CI_APP)return verifyActivePreview({root,read,receipt});
  const prior=successorReceipt(root);
  const tree='593f9205e2a224d075e8dd9bc561a18839a9c37b';
  assert.equal(ref(root,CI_HEAD+'^{tree}'),tree);
  assert.equal(ref(root,CI_HEAD+'^'),'b7d64a2a68db652480157419de2c845b179e5924');
  assert.equal(ref(root,CI_HEAD+'^^'),'97cd474627fdaae217b69607b3062fed2a247fd0');
  git(root,'merge-base','--is-ancestor',CI_HEAD,'HEAD');
  const runtimeBlobs={...prior.runtimeBlobs,'app.js':CI_APP};
  for(const [file,pin] of Object.entries(runtimeBlobs))assert.equal(ref(root,CI_HEAD+':'+file),pin,file);
  const expected={schema:'pitti.ci-runtime.v1',candidateHead:CI_HEAD,candidateTree:tree,
    predecessor:TRADE_HEAD,parentPreview:prior.parentPreview,historicalHead:prior.historicalHead,
    runtimeBlobs,changed:prior.changed,browserEvidence:'LOCAL_FIXTURES_ONLY',
    publicationAuthorized:false,productionVerified:false,androidAcceptance:'PENDING'};
  if((blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP||blob===ROSTER265_APP)||blob===FOUR264_APP||blob===DST264_APP||blob===CONTEXT263_APP||blob===SCHEDULE262_APP||blob===DROP261_APP||blob===RANK260_APP||blob===PLAN258_APP){
    const candidateTree='0bb57651a0b3426d0c54539bafa082a34c63fea1';
    assert.equal(ref(root,PLAN258_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,PLAN258_HEAD+'^'),'fe7222704b9c20d23e88ca1483f675f7e8119f7c');
    assert.equal(ref(root,PLAN258_HEAD+'^^^'),'828258ccd251c349aec01ffb8f9c661f4a2e8f3e');
    assert.equal(ref(root,'f3f7f26b1d0d7ef3985648e11d125232ee1feaa5^2'),'828258ccd251c349aec01ffb8f9c661f4a2e8f3e');
    git(root,'merge-base','--is-ancestor','f3f7f26b1d0d7ef3985648e11d125232ee1feaa5','HEAD');
    git(root,'merge-base','--is-ancestor',PLAN258_HEAD,'HEAD');
    assert.equal(ref(root,'f3f7f26b1d0d7ef3985648e11d125232ee1feaa5^{tree}'),'6b55a0ff9c23e75de8898d00153773d1ee3abc10');
    const plan258Candidate={...expected,changed:[...expected.changed,'sw.js'].sort(),candidateHead:PLAN258_HEAD,candidateTree,predecessor:SOURCE257_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':PLAN258_APP,'sw.js':'a76e6dcdefb7754712e3afeb51cdd4883ea7fd02','styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(plan258Candidate.runtimeBlobs))assert.equal(ref(root,PLAN258_HEAD+':'+file),pin,file);
    // The Companion imports the engine separately. The app.js blob is identical on both releases.
    const engine='season-decision-engine-v1.mjs';
    if((blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP||blob===ROSTER265_APP)||blob===FOUR264_APP||blob===DST264_APP||blob===CONTEXT263_APP||blob===SCHEDULE262_APP||blob===DROP261_APP||blob===RANK260_APP)assert.equal(ref(root,'HEAD:'+engine),PANEL259_ENGINE);
    if(ref(root,'HEAD:'+engine)===PANEL259_ENGINE){
      const release='9c08b349377f3fb9cb00497962f9af092dcb1906';
      assert.equal(ref(root,release+'^{tree}'),'6dc21f2b5f501a9bfa405faf399374fcc57b9907');
      assert.equal(ref(root,PANEL259_HEAD+'^'),release);
      assert.equal(ref(root,PANEL259_HEAD+'^{tree}'),'dd241bd0af13ebdef88c1bb9215ab8805c0f211a');
      git(root,'merge-base','--is-ancestor',PANEL259_HEAD,'HEAD');
      const panel={...plan258Candidate,candidateHead:PANEL259_HEAD,candidateTree:ref(root,PANEL259_HEAD+'^{tree}'),
        predecessor:PLAN258_HEAD,changed:[...plan258Candidate.changed,engine].sort(),
        runtimeBlobs:{...plan258Candidate.runtimeBlobs,[engine]:PANEL259_ENGINE}};
      for(const [file,pin] of Object.entries(panel.runtimeBlobs)){
        assert.equal(ref(root,release+':'+file),plan258Candidate.runtimeBlobs[file],file);
        assert.equal(ref(root,PANEL259_HEAD+':'+file),pin,file);
      }
      if((blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP||blob===ROSTER265_APP)||blob===FOUR264_APP||blob===DST264_APP||blob===CONTEXT263_APP||blob===SCHEDULE262_APP||blob===DROP261_APP||blob===RANK260_APP){
        const main='edb19cdf56bc02a8e68895dbc05db786b0ca8588';
        assert.equal(ref(root,main+'^{tree}'),'e00b76b3761292d734fb5ed6d43f291f152a2d71');
        assert.equal(ref(root,RANK260_HEAD+'^'),main);
        assert.equal(ref(root,RANK260_HEAD+'^{tree}'),'e753a2f26e1c077d3c274d507bef49b06c3c43b5');
        git(root,'merge-base','--is-ancestor',RANK260_HEAD,'HEAD');
        const rank={...panel,candidateHead:RANK260_HEAD,candidateTree:ref(root,RANK260_HEAD+'^{tree}'),
          predecessor:PANEL259_HEAD,runtimeBlobs:{...panel.runtimeBlobs,'app.js':RANK260_APP}};
        for(const [file,pin] of Object.entries(rank.runtimeBlobs)){
          assert.equal(ref(root,main+':'+file),panel.runtimeBlobs[file],file);
          assert.equal(ref(root,RANK260_HEAD+':'+file),pin,file);
        }
        if((blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP||blob===ROSTER265_APP)||blob===FOUR264_APP||blob===DST264_APP||blob===CONTEXT263_APP||blob===SCHEDULE262_APP||blob===DROP261_APP){
          const base='76131b05df6de9bfbad32e9095afa9470385bf5c';
          assert.equal(ref(root,base+'^{tree}'),'835009e6801425eee1f48b4478ff255bee18dda2');
          assert.equal(ref(root,DROP261_HEAD+'^'),base);
          assert.equal(ref(root,DROP261_HEAD+'^{tree}'),'ec8681ce6a5376ac19b3b5e21d5c109a2646a456');
          git(root,'merge-base','--is-ancestor',DROP261_HEAD,'HEAD');
          const drop={...rank,candidateHead:DROP261_HEAD,candidateTree:ref(root,DROP261_HEAD+'^{tree}'),
            predecessor:RANK260_HEAD,runtimeBlobs:{...rank.runtimeBlobs,'app.js':DROP261_APP}};
          for(const [file,pin] of Object.entries(drop.runtimeBlobs)){
            assert.equal(ref(root,base+':'+file),rank.runtimeBlobs[file],file);
            assert.equal(ref(root,DROP261_HEAD+':'+file),pin,file);
          }
          if((blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP||blob===ROSTER265_APP)||blob===FOUR264_APP||blob===DST264_APP||blob===CONTEXT263_APP||blob===SCHEDULE262_APP){
            const base='913c2b42824991e9b2c56158fb6576c99434bc8c';
            assert.equal(ref(root,base+'^{tree}'),'9cf9f6ac13cc56e4cc1f213a8a1e5737fa470943');
            assert.equal(ref(root,SCHEDULE262_HEAD+'^'),base);
            assert.equal(ref(root,SCHEDULE262_HEAD+'^{tree}'),'6c8c393337f2010ef6b5dfaf534b2557a354c34c');
            git(root,'merge-base','--is-ancestor',SCHEDULE262_HEAD,'HEAD');
            const schedule={...drop,candidateHead:SCHEDULE262_HEAD,candidateTree:ref(root,SCHEDULE262_HEAD+'^{tree}'),
              predecessor:DROP261_HEAD,runtimeBlobs:{...drop.runtimeBlobs,'app.js':SCHEDULE262_APP}};
            for(const [file,pin] of Object.entries(schedule.runtimeBlobs)){
              assert.equal(ref(root,base+':'+file),drop.runtimeBlobs[file],file);
              assert.equal(ref(root,SCHEDULE262_HEAD+':'+file),pin,file);
            }
            if((blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP||blob===ROSTER265_APP)||blob===FOUR264_APP||blob===DST264_APP||blob===CONTEXT263_APP){
              const base='c94c2e407b7c22e8fe442f0c45629be5ab2dfa0c';
              assert.equal(ref(root,base+'^{tree}'),'075c97c7b1545653265f1c3709576b047539d596');
              assert.equal(ref(root,CONTEXT263_HEAD+'^'),base);
              assert.equal(ref(root,CONTEXT263_HEAD+'^{tree}'),'9d472c3d127a4f66b2ed2d7e4caf76b0deb6ef07');
              git(root,'merge-base','--is-ancestor',CONTEXT263_HEAD,'HEAD');
              const context263={...schedule,candidateHead:CONTEXT263_HEAD,candidateTree:ref(root,CONTEXT263_HEAD+'^{tree}'),
                predecessor:SCHEDULE262_HEAD,runtimeBlobs:{...schedule.runtimeBlobs,'app.js':CONTEXT263_APP}};
              for(const [file,pin] of Object.entries(context263.runtimeBlobs)){
                assert.equal(ref(root,base+':'+file),schedule.runtimeBlobs[file],file);
                assert.equal(ref(root,CONTEXT263_HEAD+':'+file),pin,file);
              }
              if((blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP||blob===ROSTER265_APP)||blob===FOUR264_APP||blob===DST264_APP){
                const base='5e781c6b185213e369daadf73db38c5b5dacaaff';
                assert.equal(ref(root,base+'^{tree}'),'d84fdcadbbf74d5bac80c407c9ead3b621f1a83e');
                assert.equal(ref(root,DST264_HEAD+'^'),base);
                assert.equal(ref(root,DST264_HEAD+'^{tree}'),'6023e91e583537145d88d20cc87dc26b4ab81f26');
                git(root,'merge-base','--is-ancestor',DST264_HEAD,'HEAD');
                const dst264={...context263,candidateHead:DST264_HEAD,candidateTree:ref(root,DST264_HEAD+'^{tree}'),
                  predecessor:CONTEXT263_HEAD,runtimeBlobs:{...context263.runtimeBlobs,'app.js':DST264_APP}};
                for(const [file,pin] of Object.entries(dst264.runtimeBlobs)){
                  assert.equal(ref(root,base+':'+file),context263.runtimeBlobs[file],file);
                  assert.equal(ref(root,DST264_HEAD+':'+file),pin,file);
                }
                if((blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP||blob===ROSTER265_APP)||blob===FOUR264_APP){
                  assert.equal(ref(root,FOUR264_HEAD+'^'),'b11bc3b21b276d8ac0d079049f75383748bed6df');
                  assert.equal(ref(root,FOUR264_HEAD+'^^^'),'d72a5923df6a36cd0a0fb28010bcf7024f604dbd');
                  assert.equal(ref(root,FOUR264_HEAD+'^^^^'),DST264_HEAD);
                  assert.equal(ref(root,FOUR264_HEAD+'^{tree}'),'200a40fe29f597dc8feedb9f34d5db464981d7a9');
                  git(root,'merge-base','--is-ancestor',FOUR264_HEAD,'HEAD');
                  const four={...dst264,candidateHead:FOUR264_HEAD,candidateTree:ref(root,FOUR264_HEAD+'^{tree}'),
                    predecessor:DST264_HEAD,runtimeBlobs:{...dst264.runtimeBlobs,'app.js':FOUR264_APP}};
                  for(const [file,pin] of Object.entries(four.runtimeBlobs))assert.equal(ref(root,FOUR264_HEAD+':'+file),pin,file);
                  if((blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP||blob===ROSTER265_APP)){
                    assert.equal(ref(root,ROSTER265_HEAD+'^'),'8228ff971f3eae3a159238068a97858cfb95ba12');
                    assert.equal(ref(root,ROSTER265_HEAD+'^{tree}'),'74f93b487b2f22100e597cec1e12eb0ace6a0735');
                    git(root,'merge-base','--is-ancestor',ROSTER265_HEAD,'HEAD');
                    const roster={...four,candidateHead:ROSTER265_HEAD,candidateTree:ref(root,ROSTER265_HEAD+'^{tree}'),
                      predecessor:FOUR264_HEAD,runtimeBlobs:{...four.runtimeBlobs,'app.js':ROSTER265_APP}};
                    for(const [file,pin] of Object.entries(roster.runtimeBlobs))assert.equal(ref(root,ROSTER265_HEAD+':'+file),pin,file);
                    // app.js is identical on #266 and its successor. Bind by Git history.
                    if([ROSTER265_HEAD,'8f999d9af2b7efffefa9e54ac2bd4018a8126f39',PUBLIC266_BASE].includes(ref(root,'HEAD')))
                      return verifyBytes(receipt??roster,roster,read);
                    const route=public266Receipt(root,roster);
                    // One identity-only correction on the sealed route. Check the index during
                    // pre-commit validation and the committed blob on descendant checkouts.
                    const base='2ad770602dff048c0be9cac19c99524b43cab371',file='weekly-evidence-v2.js',pin='5bcda9c438af8d38be370936118dc9f95cb4a821';
                    assert.equal(ref(root,base+'^'),PUBLIC266_HEAD);
                    assert.equal(ref(root,base+'^{tree}'),'ca064b426db64c61df454eca8a78aa23c877e1af');
                    git(root,'merge-base','--is-ancestor',base,'HEAD');
                    assert.equal(ref(root,base+':'+file),route.runtimeBlobs[file]);
                    const staged=ref(root,'HEAD')===base;
                    assert.equal(ref(root,(staged?'':'HEAD')+':'+file),pin);
                    route.identityCorrection={base,file,previous:route.runtimeBlobs[file],current:pin};
                    route.runtimeBlobs[file]=pin;
                    if(blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP||blob===SPECIAL_APP){
                      const parent='edf6a5194896c410817627e859321a488ad813d4';
                      assert.equal(ref(root,parent+'^'),base);
                      assert.equal(ref(root,parent+'^{tree}'),'95bc6d043e7711fd23c92bd03c1a087b7c5f14ec');
                      git(root,'merge-base','--is-ancestor',parent,'HEAD');
                      const revision=blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP?'3ef92ca4484e416a4060f8d3cddd03a11b1bf321':ref(root,'HEAD')===parent?'':'HEAD';
                      const delta={'app.js':SPECIAL_APP,'_worker.js':'aaaf3b783d7639ac92a08a5663c2c11316cc64a1'};
                      for(const [path,expected] of Object.entries(delta)){
                        assert.equal(ref(root,parent+':'+path),route.runtimeBlobs[path]);
                        assert.equal(ref(root,revision+':'+path),expected);
                      }
                      route.specialPreview={parent,delta};
                      Object.assign(route.runtimeBlobs,delta);
                      if(blob===POSITION_APP||blob===SCOREBOARD_APP||blob===USAGE_APP){
                        assert.equal(ref(root,revision+'^'),parent);
                        assert.equal(ref(root,revision+'^{tree}'),'6aaa29e8084573d73dad7422cefb5d354d455ae6');
                        git(root,'merge-base','--is-ancestor',revision,'HEAD');
                        const usageRevision=blob===POSITION_APP||blob===SCOREBOARD_APP?'4df46cc89d88b0ce1f26f1c235218a405fee373b':(ref(root,'HEAD')===revision?'':'HEAD');
                        assert.equal(ref(root,usageRevision+':app.js'),USAGE_APP);
                        route.usageDisplay={parent:revision,app:USAGE_APP};
                        route.runtimeBlobs['app.js']=USAGE_APP;
                        if(blob===POSITION_APP||blob===SCOREBOARD_APP){
                          assert.equal(ref(root,usageRevision+'^'),revision);
                          assert.equal(ref(root,usageRevision+'^{tree}'),'7aa5ec45946a11f60f3521fb95bf01b69b307f68');
                          assert.equal(ref(root,usageRevision+':tools/usage-display-mobile.mjs'),'985c1d3b6a4f54c42ba2e3f3d7b1d28b8582bff3');
                          git(root,'merge-base','--is-ancestor',usageRevision,'HEAD');
                          const delta={'app.js':SCOREBOARD_APP,'_worker.js':'8d6225c8eacd923e0378042a90d0b1e45f45dad6'};
                          const aligned=blob===POSITION_APP||normalizedBlob(read('_worker.js'))==='846d8be1eba7ae37b8f44e0415fd809f9e140683';
                          const correction=aligned||normalizedBlob(read('_worker.js'))==='6c7ef23cf5c2915436bbc365af8dd6d6cc72eaa1';
                          const candidate=correction?'8c787942867ed77edbdc2ad93dcd971b7f9dd0a5':(ref(root,'HEAD')===usageRevision?'':'HEAD');
                          for(const [file,pin] of Object.entries(delta)){
                            assert.equal(ref(root,usageRevision+':'+file),route.runtimeBlobs[file]);
                            assert.equal(ref(root,candidate+':'+file),pin);
                          }
                          route.usageScoreboard={parent:usageRevision,delta};
                          Object.assign(route.runtimeBlobs,delta);
                          if(correction){
                            assert.equal(ref(root,candidate+'^'),usageRevision);
                            assert.equal(ref(root,candidate+'^{tree}'),'6e9e562952e218264fd9011ba13a1c978cd84add');
                            assert.equal(ref(root,candidate+':tools/usage-display-mobile.mjs'),'78b5338e928aa90e36ed7246ef437f5056b54764');
                            git(root,'merge-base','--is-ancestor',candidate,'HEAD');
                            const worker='6c7ef23cf5c2915436bbc365af8dd6d6cc72eaa1';
                            const cdnRevision=aligned?'e8a84d547c590b8c2fdf2290091d2c7a813c803c':(ref(root,'HEAD')===candidate?'':'HEAD');
                            assert.equal(ref(root,cdnRevision+':_worker.js'),worker);
                            route.cdnScoreboard={parent:candidate,worker};
                            route.runtimeBlobs['_worker.js']=worker;
                            if(aligned){
                              assert.equal(ref(root,cdnRevision+'^'),candidate);
                              assert.equal(ref(root,cdnRevision+'^{tree}'),'8a43c8b96097a6e88ab42334b4c78b1ab69b9664');
                              assert.equal(ref(root,cdnRevision+':tools/usage-display-mobile.mjs'),'67fd0ac61b430eab8c2397dd0c75f6963f4cca8b');
                              git(root,'merge-base','--is-ancestor',cdnRevision,'HEAD');
                              const pin='846d8be1eba7ae37b8f44e0415fd809f9e140683';
                              const transport=blob===POSITION_APP?'2951874a0e0d7fb1b689a963316130c11c7309be':(ref(root,'HEAD')===cdnRevision?'':'HEAD');
                              assert.equal(ref(root,transport+':_worker.js'),pin);
                              route.usageTransport={parent:cdnRevision,worker:pin};
                              route.runtimeBlobs['_worker.js']=pin;
                              if(blob===POSITION_APP){
                                assert.equal(ref(root,transport+'^'),cdnRevision);
                                assert.equal(ref(root,transport+'^{tree}'),'2a139834d56147ba9ebc9a093d2eefb1749401a2');
                                git(root,'merge-base','--is-ancestor',transport,'HEAD');
                                const delta={'app.js':POSITION_APP,'_worker.js':'a17ac5521d76d04ad23833eb98688fb6ef17e1c1'};
                                for(const [file,expected] of Object.entries(delta)){
                                  assert.equal(ref(root,transport+':'+file),route.runtimeBlobs[file]);
                                  assert.equal(ref(root,(qbParent??(ref(root,'HEAD')===transport?'':'HEAD'))+':'+file),expected);
                                }
                                route.publicPosition={parent:transport,delta};
                                Object.assign(route.runtimeBlobs,delta);
                                if(qbParent){
                                  assert.equal(ref(root,qbParent+'^'),transport);
                                  assert.equal(ref(root,qbParent+'^{tree}'),'5fb362ace5da961c4b18a541c11c22ed246617a4');
                                  assert.equal(ref(root,qbParent+':tools/usage-display-mobile.mjs'),'dd546a0e2829e878512d5fdcccb760fd9862026c');
                                  git(root,'merge-base','--is-ancestor',qbParent,'HEAD');
                                  assert.equal(ref(root,(outsideParent??(ref(root,'HEAD')===qbParent?'':'HEAD'))+':app.js'),QB_FORM_APP);
                                  route.qbForm={parent:qbParent,delta:{'app.js':QB_FORM_APP}};
                                  route.runtimeBlobs['app.js']=QB_FORM_APP;
                                  if(outsideParent){
                                    assert.equal(ref(root,outsideParent+'^'),qbParent);
                                    assert.equal(ref(root,outsideParent+'^{tree}'),'c92aacdf404b4bbedc7304097ae2bb9d96018a28');
                                    assert.equal(ref(root,outsideParent+':tools/usage-display-mobile.mjs'),'94c956d38e814b70200842c87e63cc9609a78cab');
                                    git(root,'merge-base','--is-ancestor',outsideParent,'HEAD');
                                    assert.equal(ref(root,(formParent??(ref(root,'HEAD')===outsideParent?'':'HEAD'))+':app.js'),OUTSIDE_APP);
                                    route.outsideCompare={parent:outsideParent,delta:{'app.js':OUTSIDE_APP}};
                                    route.runtimeBlobs['app.js']=OUTSIDE_APP;
                                    if(formParent){
                                      assert.equal(ref(root,formParent+'^'),outsideParent);
                                      assert.equal(ref(root,formParent+'^{tree}'),'1d73f0cafc25e328738394093dedbcda52f796b6');
                                      assert.equal(ref(root,formParent+':tools/usage-display-mobile.mjs'),'1ba622a8c2a9c001a6ca7150549b6583084cd88d');
                                      git(root,'merge-base','--is-ancestor',formParent,'HEAD');
                                      assert.equal(ref(root,(dstParent??(ref(root,'HEAD')===formParent?'':'HEAD'))+':app.js'),SKILL_FORM_APP);
                                      route.skillForm={parent:formParent,delta:{'app.js':SKILL_FORM_APP}};
                                      route.runtimeBlobs['app.js']=SKILL_FORM_APP;
                                      if(dstParent){
                                        assert.equal(ref(root,dstParent+'^'),formParent);
                                        assert.equal(ref(root,dstParent+'^{tree}'),'f9d3ab92a2574159acc81f04eb5be7c25cc14bd4');
                                        assert.equal(ref(root,dstParent+':tools/usage-display-mobile.mjs'),'e8ac5f84ae2218a8bccb16551fca94ff35e91175');
                                        git(root,'merge-base','--is-ancestor',dstParent,'HEAD');
                                        assert.equal(ref(root,(flexParent??(ref(root,'HEAD')===dstParent?'':'HEAD'))+':app.js'),DST_FORM_APP);
                                        route.dstForm={parent:dstParent,delta:{'app.js':DST_FORM_APP}};
                                        route.runtimeBlobs['app.js']=DST_FORM_APP;
                                        if(flexParent){
                                          assert.equal(ref(root,flexParent+'^'),dstParent);
                                          assert.equal(ref(root,flexParent+'^{tree}'),'ce5aaf06b375cf7bd74241cdff4ca7ad3b30395c');
                                          assert.equal(ref(root,flexParent+':tools/usage-display-mobile.mjs'),'8c93d249a5a451a79e3c9f5f1475f9b2c1eeb2fb');
                                          git(root,'merge-base','--is-ancestor',flexParent,'HEAD');
                                          assert.equal(ref(root,(currentParent??(ref(root,'HEAD')===flexParent?'':'HEAD'))+':app.js'),FLEX_COMPARE_APP);
                                          route.flexCompare={parent:flexParent,delta:{'app.js':FLEX_COMPARE_APP}};
                                          route.runtimeBlobs['app.js']=FLEX_COMPARE_APP;
                                          if(currentParent){
                                            assert.equal(ref(root,currentParent+'^'),flexParent);
                                            assert.equal(ref(root,currentParent+'^{tree}'),'0aa250e67a562a6a7c765ed50f4e7706f8dc0021');
                                            assert.equal(ref(root,currentParent+':tools/usage-display-mobile.mjs'),'21fd8365915b354dafccbf07d77ee3302c8786ec');
                                            git(root,'merge-base','--is-ancestor',currentParent,'HEAD');
                                            assert.equal(ref(root,(positionPreviewParent??(ref(root,'HEAD')===currentParent?'':'HEAD'))+':app.js'),CURRENT_FLEX_APP);
                                            route.currentFlex={parent:currentParent,delta:{'app.js':CURRENT_FLEX_APP}};
                                            route.runtimeBlobs['app.js']=CURRENT_FLEX_APP;
                                            if(positionPreviewParent){
                                              assert.equal(ref(root,positionPreviewParent+'^'),currentParent);
                                              assert.equal(ref(root,positionPreviewParent+'^{tree}'),'ffae3235a20ac638d0a2557daaa4aa0674c108c7');
                                              assert.equal(ref(root,positionPreviewParent+':tools/usage-display-mobile.mjs'),'e4d3690e50b1d0fffd0ed087e98953f307717965');
                                              git(root,'merge-base','--is-ancestor',positionPreviewParent,'HEAD');
                                              assert.equal(ref(root,(defenseParent??(ref(root,'HEAD')===positionPreviewParent?'':'HEAD'))+':app.js'),CURRENT_POSITION_APP);
                                              route.positionPreview={parent:positionPreviewParent,delta:{'app.js':CURRENT_POSITION_APP}};
                                              route.runtimeBlobs['app.js']=CURRENT_POSITION_APP;
                                              if(defenseParent){
                                                assert.equal(ref(root,defenseParent+'^'),positionPreviewParent);
                                                assert.equal(ref(root,defenseParent+'^{tree}'),'de657631716155b36e0ed9aedf7685c43aa53977');
                                                assert.equal(ref(root,defenseParent+':tools/usage-display-mobile.mjs'),'1f80547c7e5d460a52985cfadcc668c6cd4391d7');
                                                git(root,'merge-base','--is-ancestor',defenseParent,'HEAD');
                                                assert.equal(ref(root,(kickerDirectParent??(ref(root,'HEAD')===defenseParent?'':'HEAD'))+':app.js'),OWNED_DEFENSE_APP);
                                                route.ownedDefense={parent:defenseParent,delta:{'app.js':OWNED_DEFENSE_APP}};
                                                route.runtimeBlobs['app.js']=OWNED_DEFENSE_APP;
                                                if(kickerDirectParent){
                                                  assert.equal(ref(root,kickerDirectParent+'^'),defenseParent);
                                                  assert.equal(ref(root,kickerDirectParent+'^{tree}'),'95652f2b093f51e11ff10c158f0830a3a33a58d1');
                                                  assert.equal(ref(root,kickerDirectParent+':tools/usage-display-mobile.mjs'),'e5ffb257b90224c623018954e41e7c4522035191');
                                                  git(root,'merge-base','--is-ancestor',kickerDirectParent,'HEAD');
                                                  assert.equal(ref(root,(weatherParent??(ref(root,'HEAD')===kickerDirectParent?'':'HEAD'))+':app.js'),KICKER_DIRECT_APP);
                                                  route.kickerDirect={parent:kickerDirectParent,delta:{'app.js':KICKER_DIRECT_APP}};
                                                  route.runtimeBlobs['app.js']=KICKER_DIRECT_APP;
                                                  if(weatherParent){
                                                    assert.equal(ref(root,weatherParent+'^'),kickerDirectParent);
                                                    assert.equal(ref(root,weatherParent+'^{tree}'),'a9a55b65e936d235e9131176b29a75961268f8c1');
                                                    assert.equal(ref(root,weatherParent+':tools/usage-display-mobile.mjs'),'fda1ca175137b060178233f0ced08ad93c8623fd');
                                                    git(root,'merge-base','--is-ancestor',weatherParent,'HEAD');
                                                    const delta={'app.js':HARD_ROCK_APP,'_worker.js':'615afa5d01e505ce1e7dc274352d417ba0b351dd'};
                                                    for(const [file,pin] of Object.entries(delta)){
                                                      assert.equal(ref(root,weatherParent+':'+file),route.runtimeBlobs[file]);
                                                      assert.equal(ref(root,(news5Parent??(ref(root,'HEAD')===weatherParent?'':'HEAD'))+':'+file),pin);
                                                    }
                                                    route.hardRock={parent:weatherParent,delta};
                                                    Object.assign(route.runtimeBlobs,delta);
                                                    if(news5Parent){
                                                      assert.equal(ref(root,news5Parent+'^'),weatherParent);
                                                      assert.equal(ref(root,news5Parent+'^{tree}'),'68cac7ac5b0d21acb9a4690cf53aca4d03c7e6d4');
                                                      git(root,'merge-base','--is-ancestor',news5Parent,'HEAD');
                                                      const delta={'app.js':NEWS5_APP};
                                                      for(const [file,pin] of Object.entries(delta)){
                                                        assert.equal(ref(root,news5Parent+':'+file),route.runtimeBlobs[file]);
                                                        assert.equal(ref(root,(profileParent??(ref(root,'HEAD')===news5Parent?'':'HEAD'))+':'+file),pin);
                                                      }
                                                      route.news5={parent:news5Parent,delta};
                                                      Object.assign(route.runtimeBlobs,delta);
                                                    if(profileParent){
                                                      assert.equal(ref(root,profileParent+'^{tree}'),'2cfa3a14aa24595b77219fd68adacb3e94c8e5b3');
                                                      git(root,'merge-base','--is-ancestor',profileParent,'HEAD');
                                                      const delta={"app.js":"a7892bdcebb7f8af14c42153bcb969d262d3e72a","_worker.js":"b3bd1049f01f402969c047e19103632ce74cc788"};
                                                      for(const [file,pin] of Object.entries(delta)){
                                                        assert.equal(ref(root,profileParent+':'+file),route.runtimeBlobs[file]);
                                                        assert.equal(ref(root,(kdstParent??(ref(root,'HEAD')===profileParent?'':'HEAD'))+':'+file),pin);
                                                      }
                                                      route.profileRanks={parent:profileParent,delta};
                                                      Object.assign(route.runtimeBlobs,delta);
                                                      if(kdstParent){
                                                        assert.equal(ref(root,kdstParent+'^{tree}'),'3ccb2847aca371c40f9cfa1bcbbbc4feebbde34c');
                                                        git(root,'merge-base','--is-ancestor',kdstParent,'HEAD');
                                                        const delta={"app.js":"2f3de5b1bca3bc551ea8d7bb8cdac9d7a6ac2ec0","_worker.js":"7afedf6fbbba4baeae8da0f96d976bd8d37297a1"};
                                                        for(const [file,pin] of Object.entries(delta)){
                                                          assert.equal(ref(root,kdstParent+':'+file),route.runtimeBlobs[file]);
                                                          assert.equal(ref(root,(flexRankParent??(ref(root,'HEAD')===kdstParent?'':'HEAD'))+':'+file),pin);
                                                        }
                                                        route.kdstRanks={parent:kdstParent,delta,previousReplay:ref(root,kdstParent+':tools/profile-ranks-mobile.mjs')};
                                                        Object.assign(route.runtimeBlobs,delta);
                                                        if(flexRankParent){
                                                          assert.equal(ref(root,flexRankParent+'^{tree}'),'c07422e2e0862c15ddaf689320b5a5f24635dc64');
                                                          git(root,'merge-base','--is-ancestor',flexRankParent,'HEAD');
                                                          const delta={"app.js":"cd9c5d1a584a7e7b51881f7377f8fd1a279dcbf1","_worker.js":"ba9da0ff35e1631671f6b62338953cc5acb639cc"};
                                                          for(const [file,pin] of Object.entries(delta)){
                                                            assert.equal(ref(root,flexRankParent+':'+file),route.runtimeBlobs[file]);
                                                            assert.equal(ref(root,(kickoffParent??(ref(root,'HEAD')===flexRankParent?'':'HEAD'))+':'+file),pin);
                                                          }
                                                          route.flexRanks={parent:flexRankParent,delta,previousReplay:ref(root,flexRankParent+':tools/profile-ranks-mobile.mjs')};
                                                          Object.assign(route.runtimeBlobs,delta);
                                                          if(kickoffParent){
                                                            assert.equal(ref(root,kickoffParent+'^{tree}'),'4a86649873507da40d7d4848d0080a591a526f69');
                                                            git(root,'merge-base','--is-ancestor',kickoffParent,'HEAD');
                                                            const delta={"app.js":"46d1cb42d72d65c6b31d79429c0af8bdda4836a1"};
                                                            for(const [file,pin] of Object.entries(delta)){
                                                              assert.equal(ref(root,kickoffParent+':'+file),route.runtimeBlobs[file]);
                                                              assert.equal(ref(root,(syncParent??(ref(root,'HEAD')===kickoffParent?'':'HEAD'))+':'+file),pin);
                                                            }
                                                            route.rosterKickoff={parent:kickoffParent,delta};
                                                            Object.assign(route.runtimeBlobs,delta);
                                                            if(syncParent){
                                                              assert.equal(ref(root,syncParent+'^{tree}'),'9671c628064a68d24f44af7346ab33e184f6bada');
                                                              git(root,'merge-base','--is-ancestor',syncParent,'HEAD');
                                                              const delta={"app.js":"53eb9c1de29ce3ffda5e47cac00acb69214f5500"};
                                                              assert.equal(ref(root,syncParent+':app.js'),route.runtimeBlobs['app.js']);
                                                              assert.equal(ref(root,(wrParent??(ref(root,'HEAD')===syncParent?'':'HEAD'))+':app.js'),KICKOFF_SYNC_APP);
                                                              route.kickoffSync={parent:syncParent,delta,previousReplay:ref(root,syncParent+':tools/roster-kickoff-mobile.mjs')};
                                                              Object.assign(route.runtimeBlobs,delta);
                                                              if(wrParent){
                                                                assert.equal(ref(root,wrParent+'^{tree}'),'2a784178b006eae56b5e1a8309d3e7ca6da881c6');
                                                                git(root,'merge-base','--is-ancestor',wrParent,'HEAD');
                                                                assert.equal(ref(root,wrParent+':app.js'),KICKOFF_SYNC_APP);
                                                                assert.equal(ref(root,(rbParent??(ref(root,'HEAD')===wrParent?'':'HEAD'))+':app.js'),WR_HISTORY_APP);
                                                                route.wrHistory={parent:wrParent,delta:{'app.js':WR_HISTORY_APP}};
                                                                Object.assign(route.runtimeBlobs,route.wrHistory.delta);
                                                                if(rbParent){
                                                                  assert.equal(ref(root,rbParent+'^{tree}'),'d199bae8661b6c012f6944375091a9f9ee2f01d0');
                                                                  git(root,'merge-base','--is-ancestor',rbParent,'HEAD');
                                                                  assert.equal(ref(root,rbParent+':app.js'),WR_HISTORY_APP);
                                                                  assert.equal(ref(root,(qbHistoryParent??(ref(root,'HEAD')===rbParent?'':'HEAD'))+':app.js'),RB_HISTORY_APP);
                                                                  route.rbHistory={parent:rbParent,delta:{'app.js':RB_HISTORY_APP}};
                                                                  Object.assign(route.runtimeBlobs,route.rbHistory.delta);
                                                                  if(qbHistoryParent){
                                                                    assert.equal(ref(root,qbHistoryParent+'^{tree}'),'97b46d6e0d97228fdac99f102c8a251cdab2a530');
                                                                    git(root,'merge-base','--is-ancestor',qbHistoryParent,'HEAD');
                                                                    assert.equal(ref(root,qbHistoryParent+':app.js'),RB_HISTORY_APP);
                                                                    assert.equal(ref(root,(fallbackParent??(ref(root,'HEAD')===qbHistoryParent?'':'HEAD'))+':app.js'),QB_HISTORY_APP);
                                                                    route.qbHistory={parent:qbHistoryParent,delta:{'app.js':QB_HISTORY_APP}};
                                                                    Object.assign(route.runtimeBlobs,route.qbHistory.delta);
                                                                    if(fallbackParent){
                                                                      assert.equal(ref(root,fallbackParent+'^{tree}'),'60b25f415935ce2b2d8bc6b71eb08193fba11c37');
                                                                      git(root,'merge-base','--is-ancestor',fallbackParent,'HEAD');
                                                                      assert.equal(ref(root,fallbackParent+':app.js'),QB_HISTORY_APP);
                                                                      assert.equal(ref(root,(cardWeekParent??(ref(root,'HEAD')===fallbackParent?'':'HEAD'))+':app.js'),FALLBACK_DISPLAY_APP);
                                                                      route.fallbackDisplay={parent:fallbackParent,delta:{'app.js':FALLBACK_DISPLAY_APP}};
                                                                      Object.assign(route.runtimeBlobs,route.fallbackDisplay.delta);
                                                                      if(cardWeekParent){
                                                                        assert.equal(ref(root,cardWeekParent+'^{tree}'),'66b1edc27000cbdc7439ebbe9d7766115650ca89');
                                                                        git(root,'merge-base','--is-ancestor',cardWeekParent,'HEAD');
                                                                        assert.equal(ref(root,cardWeekParent+':app.js'),FALLBACK_DISPLAY_APP);
                                                                        assert.equal(ref(root,(ref(root,'HEAD')===cardWeekParent?'':'HEAD')+':app.js'),CARD_WEEK_APP);
                                                                        route.cardWeek={parent:cardWeekParent,delta:{'app.js':CARD_WEEK_APP}};
                                                                        Object.assign(route.runtimeBlobs,route.cardWeek.delta);
                                                                      }
                                                                    }
                                                                  }
                                                                }
                                                              }
                                                            }
                                                          }
                                                        }
                                                      }
                                                    }
                                                    }
                                                  }
                                                }
                                              }
                                            }
                                          }
                                        }
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                    return verifyBytes(receipt??route,route,read);
                  }
                  return verifyBytes(receipt??four,four,read);
                }
                return verifyBytes(receipt??dst264,dst264,read);
              }
              return verifyBytes(receipt??context263,context263,read);
            }
            return verifyBytes(receipt??schedule,schedule,read);
          }
          return verifyBytes(receipt??drop,drop,read);
        }
        return verifyBytes(receipt??rank,rank,read);
      }
      return verifyBytes(receipt??panel,panel,read);
    }
    return verifyBytes(receipt??plan258Candidate,plan258Candidate,read);
  }
  if(blob===SOURCE257_APP){
    const candidateTree='cc7660d41988068b916d5efb2d789de2beb5f6b6';
    assert.equal(ref(root,SOURCE257_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,SOURCE257_HEAD+'^'),'ec94aa5ad34a272258dd26c76032d6c37126ab76');
    assert.equal(ref(root,'eba474c579c9f0f50d2e7866e83c76e2ad8c8b26^2'),'ec94aa5ad34a272258dd26c76032d6c37126ab76');
    git(root,'merge-base','--is-ancestor','eba474c579c9f0f50d2e7866e83c76e2ad8c8b26','HEAD');
    git(root,'merge-base','--is-ancestor',SOURCE257_HEAD,'HEAD');
    assert.equal(ref(root,'eba474c579c9f0f50d2e7866e83c76e2ad8c8b26^{tree}'),'de164025a5c2fbd7563364bff5fce1f78dcbf702');
    const source257Candidate={...expected,changed:[...expected.changed,'sw.js'].sort(),candidateHead:SOURCE257_HEAD,candidateTree,predecessor:WINDSCOPE256_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':SOURCE257_APP,'sw.js':'a76e6dcdefb7754712e3afeb51cdd4883ea7fd02','styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(source257Candidate.runtimeBlobs))assert.equal(ref(root,SOURCE257_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??source257Candidate,source257Candidate,read);
  }
  if(blob===WINDSCOPE256_APP){
    const candidateTree='ad51ca182afef0d93f20fefd617195bca710a134';
    assert.equal(ref(root,WINDSCOPE256_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,WINDSCOPE256_HEAD+'^'),'3454090c11fdb6838997ed1c35b2a3852959c05e');
    assert.equal(ref(root,'3454090c11fdb6838997ed1c35b2a3852959c05e^2'),'b98f67781b1906f3660d1bc648a6723b287b9f02');
    git(root,'merge-base','--is-ancestor','3454090c11fdb6838997ed1c35b2a3852959c05e','HEAD');
    git(root,'merge-base','--is-ancestor',WINDSCOPE256_HEAD,'HEAD');
    assert.equal(ref(root,'3454090c11fdb6838997ed1c35b2a3852959c05e^{tree}'),'a032de3a0d710a28f2eecef027402ae29aad3b5c');
    const windscope256Candidate={...expected,changed:[...expected.changed,'sw.js'].sort(),candidateHead:WINDSCOPE256_HEAD,candidateTree,predecessor:BYE255_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':WINDSCOPE256_APP,'sw.js':'a76e6dcdefb7754712e3afeb51cdd4883ea7fd02','styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(windscope256Candidate.runtimeBlobs))assert.equal(ref(root,WINDSCOPE256_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??windscope256Candidate,windscope256Candidate,read);
  }
  if(blob===BYE255_APP){
    const candidateTree='6ebb0f534772d88f9896eb8ac8ef863531e163b0';
    assert.equal(ref(root,BYE255_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,BYE255_HEAD+'^'),'0192323384d0a6373b6e2a8d703ab25165016ef6');
    assert.equal(ref(root,'d2260d92b80dfd6f4c06f07e686db327958a1d61^2'),ref(root,BYE255_HEAD+'^'));
    git(root,'merge-base','--is-ancestor','d2260d92b80dfd6f4c06f07e686db327958a1d61','HEAD');
    git(root,'merge-base','--is-ancestor',BYE255_HEAD,'HEAD');
    assert.equal(ref(root,'d2260d92b80dfd6f4c06f07e686db327958a1d61^{tree}'),'1422c03532b6191c5f2159944e5f9ff41f0596f1');
    const bye255Candidate={...expected,changed:[...expected.changed,'sw.js'].sort(),candidateHead:BYE255_HEAD,candidateTree,predecessor:RESUME254_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':BYE255_APP,'sw.js':'a76e6dcdefb7754712e3afeb51cdd4883ea7fd02','styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(bye255Candidate.runtimeBlobs))assert.equal(ref(root,BYE255_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??bye255Candidate,bye255Candidate,read);
  }
  if(blob===RESUME254_APP){
    const candidateTree='0e6f91b5f141c6b519dd127763f202fc47b30d3e';
    assert.equal(ref(root,RESUME254_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,RESUME254_HEAD+'^'),'d6cf60b52a0b92586acc998ecd9cf07f3721d77e');
    assert.equal(ref(root,'808ea645ac1e0c32383943241d95600a27ec2eb1^2'),ref(root,RESUME254_HEAD+'^'));
    git(root,'merge-base','--is-ancestor','808ea645ac1e0c32383943241d95600a27ec2eb1','HEAD');
    git(root,'merge-base','--is-ancestor',RESUME254_HEAD,'HEAD');
    assert.equal(ref(root,'808ea645ac1e0c32383943241d95600a27ec2eb1^{tree}'),'bb473b35238f3d017b206d706d1d307207d306da');
    const resume254Candidate={...expected,changed:[...expected.changed,'sw.js'].sort(),candidateHead:RESUME254_HEAD,candidateTree,predecessor:WAIVER253_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':RESUME254_APP,'sw.js':'a76e6dcdefb7754712e3afeb51cdd4883ea7fd02','styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(resume254Candidate.runtimeBlobs))assert.equal(ref(root,RESUME254_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??resume254Candidate,resume254Candidate,read);
  }
  if(blob===WAIVER253_APP){
    const candidateTree='da87f5b4bffb7c97d833f97414e7d4416fbb5fc0';
    assert.equal(ref(root,WAIVER253_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,WAIVER253_HEAD+'^'),'e7a8bf4ce292e9ff85371792d675d24c6c514503');
    git(root,'merge-base','--is-ancestor',WAIVER253_HEAD,'HEAD');
    assert.equal(ref(root,'e7a8bf4ce292e9ff85371792d675d24c6c514503^{tree}'),'68163f68fbb097c8668610fa7207795f78b3bdf3');
    const waiver253Candidate={...expected,candidateHead:WAIVER253_HEAD,candidateTree,predecessor:NEWSWEEK252_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':WAIVER253_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(waiver253Candidate.runtimeBlobs))assert.equal(ref(root,WAIVER253_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??waiver253Candidate,waiver253Candidate,read);
  }
  if(blob===NEWSWEEK252_APP){
    const candidateTree='6b5d6ae2aa3370a5f9e7f1ca5592bfb30c3a47a6';
    assert.equal(ref(root,NEWSWEEK252_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,NEWSWEEK252_HEAD+'^'),'1084e8f6651c55d4455cd7527beccb62791a83aa');
    git(root,'merge-base','--is-ancestor',NEWSWEEK252_HEAD,'HEAD');
    assert.equal(ref(root,'1084e8f6651c55d4455cd7527beccb62791a83aa^{tree}'),'166c560ec4517619b209a209009597ac932f69fd');
    const newsWeek252Candidate={...expected,candidateHead:NEWSWEEK252_HEAD,candidateTree,predecessor:NEWSNAME252_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':NEWSWEEK252_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(newsWeek252Candidate.runtimeBlobs))assert.equal(ref(root,NEWSWEEK252_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??newsWeek252Candidate,newsWeek252Candidate,read);
  }
  if(blob===NEWSNAME252_APP){
    const candidateTree='979a73282c4ba75706a67bd797e348d7a442b924';
    assert.equal(ref(root,NEWSNAME252_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,NEWSNAME252_HEAD+'^'),'bcbe83c76103ff4b3dfcb5da9df7c0d8c454e4b0');
    git(root,'merge-base','--is-ancestor',NEWSNAME252_HEAD,'HEAD');
    assert.equal(ref(root,'bcbe83c76103ff4b3dfcb5da9df7c0d8c454e4b0^{tree}'),'59dbc7d145df0f3b8aa9ed065108a64f5103c821');
    const newsName252Candidate={...expected,candidateHead:NEWSNAME252_HEAD,candidateTree,predecessor:RECOVERY251_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':NEWSNAME252_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(newsName252Candidate.runtimeBlobs))assert.equal(ref(root,NEWSNAME252_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??newsName252Candidate,newsName252Candidate,read);
  }
  if(blob===RECOVERY251_APP){
    const candidateTree='f7aa38f664627b18b4c4e2387482a42297315160';
    assert.equal(ref(root,RECOVERY251_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,RECOVERY251_HEAD+'^'),'4f7f87743d14b707fe021213ed917f9266107dc4');
    git(root,'merge-base','--is-ancestor',RECOVERY251_HEAD,'HEAD');
    assert.equal(ref(root,'4f7f87743d14b707fe021213ed917f9266107dc4^{tree}'),'0fe340c1387ead05a3c7d95bb308d9dc29fb39bd');
    const recovery251Candidate={...expected,candidateHead:RECOVERY251_HEAD,candidateTree,predecessor:BYE250_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':RECOVERY251_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(recovery251Candidate.runtimeBlobs))assert.equal(ref(root,RECOVERY251_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??recovery251Candidate,recovery251Candidate,read);
  }
  if(blob===BYE250_APP){
    const candidateTree='c400bde61b98b03d30deb81587a5c10710a117e0';
    assert.equal(ref(root,BYE250_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,BYE250_HEAD+'^'),'e55219dcc7bf3277d0da58e5762f6545f429d973');
    git(root,'merge-base','--is-ancestor',BYE250_HEAD,'HEAD');
    assert.equal(ref(root,'e55219dcc7bf3277d0da58e5762f6545f429d973^{tree}'),'f6780bf305e53ba0131d98bb026787a497ef73f2');
    const bye250Candidate={...expected,candidateHead:BYE250_HEAD,candidateTree,predecessor:PWA248_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':BYE250_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(bye250Candidate.runtimeBlobs))assert.equal(ref(root,BYE250_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??bye250Candidate,bye250Candidate,read);
  }
  if(blob===PWA248_APP){
    const candidateTree='aac40256a376e5acd49e1bb9a0e26cea2ce9874d';
    assert.equal(ref(root,PWA248_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,PWA248_HEAD+'^'),'754fef290bd0f04ac5bba49d3b846c1cd3f1c5d5');
    git(root,'merge-base','--is-ancestor',PWA248_HEAD,'HEAD');
    assert.equal(ref(root,'754fef290bd0f04ac5bba49d3b846c1cd3f1c5d5^{tree}'),'f7b921a20ce1abb0259c64c52988cdda5c9ef676');
    const pwa248Candidate={...expected,candidateHead:PWA248_HEAD,candidateTree,predecessor:RB247_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':PWA248_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(pwa248Candidate.runtimeBlobs))assert.equal(ref(root,PWA248_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??pwa248Candidate,pwa248Candidate,read);
  }
  if(blob===RB247_APP){
    const candidateTree='527f8e241c00e731684b9e945a8281a60d0d928b';
    assert.equal(ref(root,RB247_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,RB247_HEAD+'^'),'21df400866608671d6a76dfa0c63e5c599580f4f');
    git(root,'merge-base','--is-ancestor',RB247_HEAD,'HEAD');
    assert.equal(ref(root,'21df400866608671d6a76dfa0c63e5c599580f4f^{tree}'),'4b42bd951619770c084e4c2448e1e61e32e5f4d2');
    const rb247Candidate={...expected,candidateHead:RB247_HEAD,candidateTree,predecessor:LINEUP_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':RB247_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(rb247Candidate.runtimeBlobs))assert.equal(ref(root,RB247_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??rb247Candidate,rb247Candidate,read);
  }
  if(blob===LINEUP_APP){
    const candidateTree='f08bcea4d2a418ed22ef589949ba51d2f3508b21';
    assert.equal(ref(root,LINEUP_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,LINEUP_HEAD+'^'),'90f15a2a8ffb19edf4a500e54254063b57714114');
    git(root,'merge-base','--is-ancestor',LINEUP_HEAD,'HEAD');
    assert.equal(ref(root,'90f15a2a8ffb19edf4a500e54254063b57714114^{tree}'),'5ddbb2600a9b5920514018716f115977575b7552');
    const lineupCandidate={...expected,candidateHead:LINEUP_HEAD,candidateTree,predecessor:DST_KICKER_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':LINEUP_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(lineupCandidate.runtimeBlobs))assert.equal(ref(root,LINEUP_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??lineupCandidate,lineupCandidate,read);
  }
  if(blob===DST_KICKER_APP){
    const candidateTree='ee5dab7c1f6551a5443e37addf0649ad5268b36c';
    assert.equal(ref(root,DST_KICKER_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,DST_KICKER_HEAD+'^'),'1116b3a4285629b155086161924c1a6f98cce9ad');
    assert.equal(ref(root,DST_KICKER_HEAD+'^^'),'f996a3750d9877cf240a16b6f53fa98ad6465840');
    git(root,'merge-base','--is-ancestor',DST_KICKER_HEAD,'HEAD');
    assert.equal(ref(root,'f996a3750d9877cf240a16b6f53fa98ad6465840^{tree}'),'a27ac8f2a002b2dcce6e3dd8fc31a697e7260bb0');
    const dstKickerCandidate={...expected,candidateHead:DST_KICKER_HEAD,candidateTree,predecessor:PAIR_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':DST_KICKER_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(dstKickerCandidate.runtimeBlobs))assert.equal(ref(root,DST_KICKER_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??dstKickerCandidate,dstKickerCandidate,read);
  }
  if(blob===PAIR_APP){
    const candidateTree='a597292e9d943fcea51c4743d3b010155fe8dedd';
    assert.equal(ref(root,PAIR_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,PAIR_HEAD+'^'),STARTUP_HEAD);
    git(root,'merge-base','--is-ancestor','afed96b18ed7346642322d478f05800a124443fa','HEAD');
    assert.equal(ref(root,'afed96b18ed7346642322d478f05800a124443fa^{tree}'),'d892ee8d599b7348cb9cc8fb56e46075c189609f');
    const pairCandidate={...expected,candidateHead:PAIR_HEAD,candidateTree,predecessor:STARTUP_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':PAIR_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(pairCandidate.runtimeBlobs))assert.equal(ref(root,PAIR_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??pairCandidate,pairCandidate,read);
  }
  if(blob===STARTUP_APP){
    const candidateTree='deefc85892746124c5166670b23309f2ef4c74fd';
    assert.equal(ref(root,STARTUP_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,STARTUP_HEAD+'^'),'57a420c97073923064709e339d7d1f4787dacf03');
    git(root,'merge-base','--is-ancestor',STARTUP_HEAD,'HEAD');
    const startupCandidate={...expected,candidateHead:STARTUP_HEAD,candidateTree,predecessor:PLAYOFF_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':STARTUP_APP,'styles.css':'ff52ba84400cbdfcc2639f7b1fc1ad58f03b1452'}};
    for(const [file,pin] of Object.entries(startupCandidate.runtimeBlobs))assert.equal(ref(root,STARTUP_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??startupCandidate,startupCandidate,read);
  }
  if(blob===PLAYOFF_APP){
    const candidateTree='1b1b1c684deee0fb402fcb92369844db23364ebb';
    assert.equal(ref(root,PLAYOFF_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,PLAYOFF_HEAD+'^'),'eba9065ca6da2b5129a9c00731834a2b8f21296d');
    git(root,'merge-base','--is-ancestor',PLAYOFF_HEAD,'HEAD');
    const playoffCandidate={...expected,candidateHead:PLAYOFF_HEAD,candidateTree,predecessor:NEWS_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':PLAYOFF_APP}};
    for(const [file,pin] of Object.entries(playoffCandidate.runtimeBlobs))assert.equal(ref(root,PLAYOFF_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??playoffCandidate,playoffCandidate,read);
  }
  if(blob===NEWS_APP){
    const candidateTree='b0aefbddfe7edd9a1d6aac1a72c549e6c37ee681';
    assert.equal(ref(root,NEWS_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,NEWS_HEAD+'^'),'208300e1001d77059fcd0124f3bd8f17012f3f26');
    git(root,'merge-base','--is-ancestor',NEWS_HEAD,'HEAD');
    const newsCandidate={...expected,candidateHead:NEWS_HEAD,candidateTree,predecessor:STATUS_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':NEWS_APP}};
    for(const [file,pin] of Object.entries(newsCandidate.runtimeBlobs))assert.equal(ref(root,NEWS_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??newsCandidate,newsCandidate,read);
  }
  if(blob===STATUS_APP){
    const candidateTree='0da2caf71e8cac5fd57252d99cddb8f8b9cc3d6c';
    assert.equal(ref(root,STATUS_HEAD+'^{tree}'),candidateTree);
    assert.equal(ref(root,STATUS_HEAD+'^'),'b42962e88368d1a2ae63073c664ad1d99c728178');
    git(root,'merge-base','--is-ancestor',STATUS_HEAD,'HEAD');
    const tradeStatusCandidate={...expected,candidateHead:STATUS_HEAD,candidateTree,predecessor:CI_HEAD,
      runtimeBlobs:{...runtimeBlobs,'app.js':STATUS_APP}};
    for(const [file,pin] of Object.entries(tradeStatusCandidate.runtimeBlobs))assert.equal(ref(root,STATUS_HEAD+':'+file),pin,file);
    return verifyBytes(receipt??tradeStatusCandidate,tradeStatusCandidate,read);
  }
  return verifyBytes(receipt??expected,expected,read);
}

export function verifyCurrentRuntime({root='.',receipt=buildPreviewReceipt(root),read=file=>fs.readFileSync(root+'/'+file)}={}){
  return verifyBytes(receipt,buildPreviewReceipt(root),read);
}

function public266Receipt(root,roster){
  assert.equal(ref(root,PUBLIC266_BASE+'^2^'),ROSTER265_HEAD);
  assert.equal(ref(root,PUBLIC266_BASE+'^{tree}'),'7815cd74d7794610d2fb77be8f2a7df5f292028b');
  assert.equal(ref(root,PUBLIC266_HEAD+'^'),PUBLIC266_BASE);
  const candidateTree=ref(root,PUBLIC266_HEAD+'^{tree}');
  assert.equal(candidateTree,'a8a5df3c494462e5b729bf98e6b3b70c424b3f70');
  git(root,'merge-base','--is-ancestor',PUBLIC266_HEAD,'HEAD');
  const runtimeBlobs={...roster.runtimeBlobs,...public266Delta};
  for(const [commit,blobs] of [[PUBLIC266_BASE,roster.runtimeBlobs],[PUBLIC266_HEAD,runtimeBlobs]]){
    const entries=git(root,'ls-tree','-z',commit,'--',...RUNTIME_FILES).toString().split('\0').filter(Boolean);
    assert.deepEqual(entries.sort(),RUNTIME_FILES.map(file=>'100644 blob '+blobs[file]+'\t'+file).sort());
  }
  assert.deepEqual(RUNTIME_FILES.filter(f=>runtimeBlobs[f]!==roster.runtimeBlobs[f]).sort(),Object.keys(public266Delta));
  return {...roster,candidateHead:PUBLIC266_HEAD,candidateTree,predecessor:ROSTER265_HEAD,release:PUBLIC266_BASE,
    runtimeBlobs,changed:[...new Set([...roster.changed,...Object.keys(public266Delta)])].sort()};
}

function verifyBytes(receipt,expectedReceipt,read){
  assert.deepEqual(receipt,expectedReceipt,'preview receipt must match immutable Git sources, without promotion claims');
  for(const [file,expected] of Object.entries(receipt.runtimeBlobs)){
    assert.equal(normalizedBlob(read(file)),expected,'runtime blob mismatch: '+file);
  }
  return receipt;
}

export function historicalAuthorityForPreview(authority,root='.'){
  const out={};
  for(const [file,active] of Object.entries(authority)){
    const frozen=git(root,'show',HISTORICAL_HEAD+':'+file).toString('utf8');
    const historical=file.endsWith('.json')?JSON.parse(frozen):frozen;
    if(file!=='app.js'){
      assert.deepEqual(typeof active==='string'?active.replace(/\r\n/g,'\n'):active,historical,
        'unexpected authority change: '+file);
    }
    out[file]=historical;
  }
  return out;
}

export function previewAuthorityContext(authority,root='.',historyRoot=root){
  const appBlob=normalizedBlob(authority['app.js']);
  if(!isValidationBlob(appBlob))
    return {authority:Object.fromEntries(Object.entries(authority).map(([k,v])=>[k,typeof v==='string'?v.replace(/\r\n/g,'\n'):v])),receipt:null};
  const receipt=verifyValidationRuntime({root:historyRoot,read:file=>fs.readFileSync(root+'/'+file)});
  assert.equal(appBlob,receipt.runtimeBlobs['app.js'],'authority runtime mismatch');
  return {authority:historicalAuthorityForPreview(authority,historyRoot),receipt};
}

export function previewHistoricalFile(receipt,file,root='.',historyRoot=root){
  if(receipt&&receipt.changed.includes(file))
    return git(historyRoot,'show',HISTORICAL_HEAD+':'+file).toString('utf8');
  return fs.readFileSync(root+'/'+file,'utf8');
}
