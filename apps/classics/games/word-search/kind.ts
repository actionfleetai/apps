// Whether letters that chance put side by side spell something children should
// not read. The words themselves are not here: only a number made from each,
// so that nobody meets them in the source either. A few innocent runs of
// letters have the same number, and are avoided as well: that harms nothing.
// kind.make.ts makes the list again.

export const SHORTEST = 3;
export const LONGEST = 10;

/** A number below 36 to the power of 5 for a run of small letters. */
export function signOf(run: string): number {
  let sign = 7;
  for (let n = 0; n < run.length; n++) sign = (sign * 31 + run.charCodeAt(n)) % 60466169;
  return sign;
}

const SIGNS =
  '000wv02onl06j9j06jhv06joa06kdm06kgj06l7806lnd06mxx06my606nf906np406nvp06o1606o6106o9j06q0l06ri206u4306ug906up306uu706uuf06wbn06wov06wwx06xiw06zvs06zw1' +
  '0717x071z2087lh099950h5up0h9h70hdwz0hdxd0hdxe0k03k0k0eo0m9r00o0yi0rw730rw7h0uah10uah70vrp30wqaq0ygee116pt117ce13u5313yq113yqf16b7017mt31a8a31kxmb1kzsp' +
  '1kzt91l2rr1l2rv1nbyd1pylp1tyk81tyqk1xieh1xk9h1xk9v1xk9w1yjp9265jv2a5182aodv2aoh52b81t2b8272e9x82fhxu2fi4a2odlw2oldr2olem2r3wm2r4zn2r5332ssh12thhr2xiba' +
  '2xist2xjzv2zc23313yr313z73clq13cltx3kyp63p3k73qewz3ry623s67k3s7p83s7pm3s7pn3sz023tdkm3trt53x4ck42j9j4bri44by084c3674c4ne4ebq44ei0w4h6rj4iq4p4iqfn4iswx' +
  '4kar34la714ld9b4lfv44lfvc4lklm4lp0x4mbpl4ntv14oiji4oijp4px804vuqu4y22z5099s50x4t5104g58inf5gn9d5h7lw5kzfs5mlak5msgw5mtun5muc25mx8q5n7lm5n7pv5na9j5ndg4' +
  '5nhux5nhvx5nhw15nhwn5nhxb5njah5njt55nmbk5nmhm5nrfx5nu835o2jf5o4m35o4ri5o4wi5o6sl5o9bz5ohbg5ohgl5ok4r5on5g5on6z5on7e5onc65oruz5orwn5oryj5os435ou935owa5' +
  '5owb55oz7a5ph3t5prk45pvuv5pzmt5q3xt5q60u5qepn5qhct5qkdq5qouj5qowy5qoxi5qp3d5qta25qwak5r43r5r4ck5r73k5rblo5rbsg5sela5shgg5shmu5t48v5t49x5t4bm5tlck5to2t' +
  '5tojx5ton45tvn35u0c15u88v5ubgz5ue175ue8t5uvfv5uvmx5v9xr5vivc5vlqu5vro35vusc5vxlr5vy2t5vy2u5w82j5w82y5wb8j5wbds5wfos5wfq55wfqf5wfsy5wjv35wka45x70v5xfcb' +
  '5xu405y3xr5y75u5y7675y7d35y9dx5ya4m5ya545yam75ybcw5ybyf5yd3x5yda65ydae5yg215ygup5yrxn5yvcr5z46y5z47x5z5a55z7i55zoqx5zq4z5zzaf60e1c60m8e60s5s60s6260wgb' +
  '60wl061lxf62p9x64jjy6834t689rv6lp356nn596o7s36oop76s2766sosx6t2hx71pg473nyq7aif87c72n7pz5x7r07a7rbu87vio48yuyi9a83u9an5q9aq0q9aq5e9j9qa9j9xq9na3k9na6k' +
  '9na709nqyr9sohf9tqms9uzai9wsqca226va27bpapcovb10dqb6fadb7cqtb7hctb9tewb9tw5bat3ubenmgbeq9dbgm93bgxggbkai3bu4vcbv3jlcgrkpci3l0crk7kcrkb0crl1fcrl1tct9kx' +
  'd1g9pd31hzd38t7d38tld42ggd5261d5uvxd6e1od7mqsd9o9cda4q0daxhpdc009dcxnodddbhdddkrdg708diql9diqwldiqx0dn6kgdxt8nean6cedt09eohe3epglrerxyqes1moes3cbeya4l' +
  'eyh29eyzoef02vbf02vpf18wqf57agfnz49fo0uvfskecgkfqfglfymhbe7vhcslvhiqbjhq14yi48tzilplfit6djitve6iurf1ivua6iwiodiwlnjj4e8sj9e4jjg8awk8mghkasv2kd3t9kfcit' +
  'kk3n7kk3quksr44ksr63kt1nol15onl32qdl33drl7cgwlo1kgluyhjlvjzilzma6m75p4mpbpumpbsqmvxltn0zp4n4uomnxaejo3tsoocy0tom4awom4ecooxiloqsh5ot6x3ouq5movd7kp51s1' +
  'pwddipzfcmq30elq94lsq9575q957bq9irkqidnyqidquqj0naqj7bjqmqv8qshdnqshjoqsz6cqz69wrhc5vrwe3ls9kk2s9l1hseztzshivctslxhtz8twtzsrdu02huu2h9au2h9eu588uucfqg' +
  'ucsvpud4k9ud4rpug73yugc6duggmzulzf4ulzfkuqmuuur9lwurfpzuw5ygv4fc1v4foav4jt4v4p0nv86g8v8ejnv8elev8ihlv8l7qvbzi3vccjevcd9xvcg48vgmopvj12kvlwmwvm7p1vnmqe' +
  'vnr4yvo7xjvpsa0vrz4kvrz4qvs7tpvs81xvs83hvv0umvv0y2w3514w4loaw4n6hw50zcw5ckpw7e59w7eafw84avwb213wc78ewdxv1we0rmwe23dwftpawia3mwqe9nwqt61wrhm5wuyudwx9to' +
  'wxikex2kb2x6nbnx6qffx6rvux6rwzx8yskx8yw7x95ifx9bedx9bvsxdc7cxdoqyxh9fyxh9gexhe7yxq33ixqj2oxqnupxqo0xxsx18xvlexxzdemxzlrey1bb2y1bguy2rizy5rdby5t7dy8pzz' +
  'ya96syab92ycqx7yd98zyezp4yf467yj696yj9ajyn42pypj8ayvud3yvudkz2fbkzcea3zeuypzgk34zistdzitbnzitc1zm3raznff7zo0ufzqld2zr7k4zxg8ezxscl';

let signs: Set<number> | null = null;
export function isUnkind(run: string): boolean {
  if (!signs) {
    signs = new Set();
    for (let n = 0; n < SIGNS.length; n += 5) signs.add(parseInt(SIGNS.slice(n, n + 5), 36));
  }
  return run.length >= SHORTEST && run.length <= LONGEST && signs.has(signOf(run));
}
