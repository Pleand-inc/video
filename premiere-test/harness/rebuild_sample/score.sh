# score.sh <video>: per-frame SSIM against the finished frames
S=/private/tmp/claude-501/s/131786268814/scratchpad; cd /Users/pleand/coding/video/premiere-test/rebuild
ffmpeg -hide_banner -i $1 -framerate 24 -start_number 0 -i ref/f_%03d.png -filter_complex "[0:v]format=yuv420p,settb=1/24,setpts=N[a];[1:v]format=yuv420p,settb=1/24,setpts=N[b];[a][b]ssim=stats_file=$S/ssim.txt" -f null - 2>&1 | grep -o 'SSIM.*'
awk '{for(i=1;i<=NF;i++) if($i ~ /^All:/){split($i,a,":"); v[NR-1]=a[2]}} END{m=9; for(i=0;i<NR;i++){s+=v[i]; if(v[i]<m){m=v[i];w=i}} printf "frames %d mean %.4f worst %.4f at %d\n",NR,s/NR,m,w; for(i=0;i<NR;i+=4) printf "%d:%.3f ",i,v[i]; print ""}' $S/ssim.txt
