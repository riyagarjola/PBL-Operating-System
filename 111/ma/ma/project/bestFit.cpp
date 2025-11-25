#include <vector>
#include <limits>

struct Partition {
    int max_empty_size;
};

int bestFit(const std::vector<Partition>& partitions, int process_size) {
    int min_diff = std::numeric_limits<int>::max();
    int index = -1;  // use -1 instead of null in C++
    
    for (size_t i = 0; i < partitions.size(); ++i) {
        int available = partitions[i].max_empty_size;
        if (available >= process_size && (available - process_size) < min_diff) {
            min_diff = available - process_size;
            index = static_cast<int>(i);
        }
    }

    return index;
}
