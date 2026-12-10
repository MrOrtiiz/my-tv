#!/bin/bash
# Bygger väckordsmotorn två gånger av samma källor: hejorti.wasm (webben) och mww_test (jämförelse på datorn).
set -e
G=$(cd "$(dirname "$0")" && pwd); S=${SRC:?SRC = mappen med motorn och beroendena, se README.md}; O=${OUT:-$G/out}; mkdir -p $O/wasm $O/native
FE=$S/tflm/tensorflow/lite/experimental/microfrontend/lib; M=$S/tflm/tensorflow/lite/micro; L=$S/tflm/tensorflow/lite
mkdir -p $S/kissfft/tools; cp -f $S/kissfft/kiss_fftr.c $S/kissfft/kiss_fftr.h $S/kissfft/tools/
FE_SRC="$FE/fft.cc $FE/fft_util.cc $FE/kiss_fft_int16.cc $FE/filterbank.c $FE/filterbank_util.c $FE/frontend.c $FE/frontend_util.c $FE/log_lut.c $FE/log_scale.c $FE/log_scale_util.c $FE/noise_reduction.c $FE/noise_reduction_util.c $FE/pcan_gain_control.c $FE/pcan_gain_control_util.c $FE/window.c $FE/window_util.c"
TF_SRC="$M/micro_interpreter.cc $M/micro_allocator.cc $M/micro_context.cc $M/micro_op_resolver.cc $M/micro_utils.cc $M/micro_log.cc $M/flatbuffer_utils.cc $M/memory_helpers.cc $M/micro_allocation_info.cc $M/micro_interpreter_context.cc $M/micro_interpreter_graph.cc $M/micro_resource_variable.cc $M/micro_profiler.cc $M/micro_time.cc $M/system_setup.cc $M/fake_micro_context.cc $M/debug_log.cc $M/arena_allocator/single_arena_buffer_allocator.cc $M/arena_allocator/non_persistent_arena_buffer_allocator.cc $M/arena_allocator/persistent_arena_buffer_allocator.cc $M/memory_planner/greedy_memory_planner.cc $M/memory_planner/linear_memory_planner.cc $M/memory_planner/non_persistent_buffer_planner_shim.cc $M/tflite_bridge/micro_error_reporter.cc $M/tflite_bridge/flatbuffer_conversions_bridge.cc $S/tflm/tensorflow/compiler/mlir/lite/core/api/error_reporter.cc $L/core/c/common.cc $L/core/api/flatbuffer_conversions.cc $L/core/api/tensor_utils.cc $L/kernels/kernel_util.cc $L/kernels/internal/common.cc $L/kernels/internal/quantization_util.cc $L/kernels/internal/portable_tensor_utils.cc $L/kernels/internal/tensor_ctypes.cc $L/kernels/internal/runtime_shape.cc $L/kernels/internal/reference/portable_tensor_utils.cc $S/tflm/tensorflow/compiler/mlir/lite/schema/schema_utils.cc"
for k in conv conv_common depthwise_conv depthwise_conv_common fully_connected fully_connected_common pooling pooling_common reshape reshape_common softmax softmax_common logistic logistic_common add add_common mul mul_common quantize quantize_common dequantize dequantize_common activations activations_common pad pad_common concatenation strided_slice strided_slice_common pack unpack kernel_util micro_tensor_utils call_once var_handle read_variable assign_variable split_v reduce reduce_common; do TF_SRC="$TF_SRC $M/kernels/$k.cc"; done
ENG_SRC="$S/MicroWakeWordEngine.cpp $S/MicroFrontendWrapper.cpp $G/mww_api.cpp"
INC="-I$S -I$S/tflm -I$S/kissfft -I$S/flatbuffers/include -I$S/gemmlowp -I$S/ruy"
DEF="-DFIXED_POINT=16 -DTF_LITE_STATIC_MEMORY -DTF_LITE_DISABLE_X86_NEON -DNDEBUG"
W="-Wno-unused-parameter -Wno-sign-compare -Wno-missing-field-initializers -Wno-unused-variable -Wno-unused-function -w"
build() { # $1=out dir $2=cc $3=cxx $4=extra flags
  local od=$1 objs=""; mkdir -p $od
  for f in $FE_SRC $TF_SRC $ENG_SRC; do
    o=$od/$(echo $f | sed "s#$S/##;s#$G/##;s#/#_#g").o
    case $f in *.c) $2 $4 -O3 -ffast-math $DEF $INC $W -c $f -o $o ;; *) $3 $4 -O3 -ffast-math -std=c++17 -fno-exceptions -fno-rtti $DEF $INC $W -c $f -o $o ;; esac &
    objs="$objs $o"; [ $(jobs -r | wc -l) -ge 2 ] && wait -n
  done; wait; echo "$objs"
}
case "$1" in
  wasm)
    objs=$(build $O/wasm clang clang++ "--target=wasm32-wasi" | tail -1)
    clang --target=wasm32-wasi -O3 -c $G/wasm_stubs.c -o $O/wasm/stubs.o
    clang++ --target=wasm32-wasi -mexec-model=reactor -O3 -fno-exceptions $objs $O/wasm/stubs.o -o $O/hejorti.wasm -Wl,--strip-all -Wl,-z,stack-size=262144 -Wl,--initial-memory=4194304
    ls -la $O/hejorti.wasm ;;
  native)
    objs=$(build $O/native gcc g++ "" | tail -1)
    g++ -O3 $objs $G/test_main.cpp -o $O/mww_test && ls -la $O/mww_test ;;
esac
